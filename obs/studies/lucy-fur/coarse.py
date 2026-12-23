"""A lighter mesh for small pictures: fewer triangles over the same points.

Points are only left out, never moved, so skin weights, unwraps and the shapes
for sitting, lying, sleeping and blinking serve both meshes. A point on a seam
of the unwrap (several rows at one place) always stays.
"""
import heapq


def coarse(index, place, p, keep, target):
    """index: triangles of rows; place: the point each row lies on; p: points; keep: how dear each row is."""
    P = [tuple(map(float, v)) for v in p]
    faces = [tuple(map(int, t)) for t in index]
    at = [set() for _ in place]
    for i, f in enumerate(faces):
        for v in f:
            at[v].add(i)
    rows = {}
    for r, v in enumerate(place):
        rows.setdefault(int(v), []).append(r)
    seam = {r for g in rows.values() if len(g) > 1 for r in g}

    def normal(a, b, c):
        ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
        return uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx

    def best(v):
        """The neighbour that v can fall onto with the least change of shape."""
        ring = [faces[i] for i in at[v]]
        old = [normal(*(P[k] for k in f)) for f in ring]
        around = {k for f in ring for k in f if k != v}
        if len(around) != len(ring):                                          # an open edge
            return None
        out = None
        for u in around:
            cost, a = 0., P[u]
            for f, n in zip(ring, old):
                size = (n[0] ** 2 + n[1] ** 2 + n[2] ** 2) ** .5 or 1e-12
                b = P[v]
                cost += abs((a[0] - b[0]) * n[0] + (a[1] - b[1]) * n[1] + (a[2] - b[2]) * n[2])      # volume lost or gained
                if u in f:
                    continue
                m = normal(*(P[u] if k == v else P[k] for k in f))
                new = (m[0] ** 2 + m[1] ** 2 + m[2] ** 2) ** .5
                if n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < .55 * size * new or new < 1e-9:
                    cost = None
                    break
            if cost is not None:
                far = sum((P[u][k] - P[v][k]) ** 2 for k in range(3))
                cost = (cost + 2e-3 * far ** 1.5) * float(keep[v])
                # The two rings may share only the two points beside the edge.
                if out is None or cost < out[0]:
                    ring_u = {k for i in at[u] for k in faces[i] if k != u}
                    if len(around & ring_u) == 2:
                        out = cost, u
        return out
    heap, stamp = [], [0] * len(place)
    for v in range(len(place)):
        if v not in seam and at[v]:
            b = best(v)
            if b:
                heapq.heappush(heap, (b[0], v, b[1], 0))
    left = len(faces)
    while heap and left > target:
        cost, v, u, when = heapq.heappop(heap)
        if when != stamp[v] or not at[v]:
            continue
        ring = {k for i in at[v] for k in faces[i] if k != v}
        for i in list(at[v]):
            f = faces[i]
            if u in f:
                for k in f:
                    at[k].discard(i)
                faces[i] = None
                left -= 1
            else:
                faces[i] = tuple(u if k == v else k for k in f)
                at[u].add(i)
        at[v] = set()
        for k in ring:
            stamp[k] += 1
            if k not in seam:
                b = best(k)
                if b:
                    heapq.heappush(heap, (b[0], k, b[1], stamp[k]))
    return [f for f in faces if f]
