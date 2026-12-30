"""Put one garment of a freshly packed file into the file the cabin loads, and leave every other byte of it alone.

  python3 studies/clothes/put_in.py WORK/clothes.bin public/assets/obs/milo/clothes.bin trousers

Shirts and trousers are worked on apart (the shirts have shapes that pack.py does not make), so nobody packs the whole file.
"""
import json
import struct
import sys


def read(path):
    raw = open(path, 'rb').read()
    assert raw[:4] == b'CLTH', path
    n = struct.unpack('<I', raw[4:8])[0]
    heads = json.loads(raw[8:8 + n])
    ends = [h['bytes'] for h in heads[1:]] + [len(raw) - 8 - n]
    return [(h, raw[8 + n + h['bytes']:8 + n + e]) for h, e in zip(heads, ends)]


def write(path, parts):
    heads, blob = [], b''
    for head, body in parts:
        heads.append(dict(head, bytes=len(blob)))
        blob += body
    head = json.dumps(heads).encode()
    head += b' ' * (-len(head) % 4)
    open(path, 'wb').write(b'CLTH' + struct.pack('<I', len(head)) + head + blob)


if __name__ == '__main__':
    source, target, name = sys.argv[1:4]
    new = {h['name']: (h, b) for h, b in read(source)}[name]
    was = read(target)
    write(target, [new if h['name'] == name else (h, b) for h, b in was])
    now = read(target)
    same = all(a[1] == b[1] and {k: v for k, v in a[0].items() if k != 'bytes'} == {k: v for k, v in b[0].items() if k != 'bytes'} for a, b in zip(was, now) if a[0]['name'] != name)
    assert same, 'another garment has changed'
    print(name, 'put in;', ', '.join(h['name'] for h, _ in now if h['name'] != name), 'as they were')
