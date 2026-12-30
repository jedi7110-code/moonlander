"""One head from the scan: likeness, sculpt, open eyes, mouth, neck."""
import numpy as np
import face
import lids
import likeness
import people
import rebase
import scan
from sculpting import normals


class Head:
    def __init__(self, who):
        self.who = who
        sp, sf, _ = scan.load()
        marks = likeness.on_scan(sp, sf)
        if who == 'milo':
            offsets, self.cameras, self.error = likeness.solve(marks)
        else:
            offsets = {k: np.array(people.CURTIS[k]) / 55 for k in marks if k in people.CURTIS}
        self.scan, self.f, self.uv, self.part, self.rims = face.topology(who == 'milo')
        self.shape = lambda p: people.SCULPT[who](likeness.warp(p, marks, offsets))
        closed = self.shape(self.scan)
        if who == 'milo':                                # his points on the sculptor's head (rebase.py)
            hems = np.zeros(len(closed), bool)
            for rim in self.rims.values():
                for grid in rim.values():
                    hems[grid] = True
            closed, field, _ = rebase.laid(closed, self.f, self.part, hems)
            closed = rebase.cornered(closed, self.f, self.rims)
            was = self.shape
            self.shape = lambda p: (lambda q: q + field(q))(was(p))
        else:                                            # and Curtis's on his (curtis_head.py)
            import curtis_head
            closed, there = curtis_head.laid(closed, self.f, self.part)
            was = self.shape
            self.shape = lambda p: there(was(p))
        look = people.EYES[who]
        surface = lambda x, y: face.front(closed, self.f, np.array([x]), np.array([y]))[0]
        self.eyes = {k: lids.Eye(k, closed[self.rims[k][1][0]], look, surface) for k in 'RL'}
        self.closed, self.open = closed, closed
        for k, eye in self.eyes.items():
            self.closed = eye.hem(eye.clear(self.closed, self.part[k]), self.rims[k])
            self.open = eye.hem(eye.clear(eye.open(self.open, self.part[k]), self.part[k]), self.rims[k])
        if who == 'milo':
            self.closed = rebase.shut(self.closed, self.f, self.eyes, self.rims)
            self.open = rebase.lids(self.open, self.closed, self.f, self.part, self.eyes, self.rims)

    def normals(self, p=None):
        return normals(self.open if p is None else p, self.f)
