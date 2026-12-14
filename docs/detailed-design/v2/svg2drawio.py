"""Chuyển SVG do PlantUML xuất (class + sequence, trắng đen) sang trang draw.io giữ nguyên bố cục.

Class: mỗi class thành khối class draw.io (swimlane + stackLayout, có ô thuộc tính / phương thức sửa được),
dây "Uses" nối thật vào hai class.
Sequence: participant / actor / database thành umlLifeline, message thành mũi tên có nhãn, alt/opt/loop/par
thành umlFrame, else thành nét đứt, note thành shape note.
"""
import html
import math
import re
import xml.etree.ElementTree as ET

SVG = "{http://www.w3.org/2000/svg}"
FONT = "fontFamily=Arial;fontColor=#000000;"
BLACK = "strokeColor=#000000;"


def tag(e):
    return e.tag.replace(SVG, "")


def num(v):
    return float(v)


def nums(s):
    return [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", s or "")]


def esc(s):
    return html.escape(s, quote=False)


def style_of(e):
    return (e.get("style") or "") + ";" + ";".join(f"{k}:{v}" for k, v in e.attrib.items())


def is_dashed(e):
    return "stroke-dasharray" in (e.get("style") or "")


class Text:
    def __init__(self, e):
        self.x = num(e.get("x"))
        self.y = num(e.get("y"))
        self.w = num(e.get("textLength") or 0)
        self.s = (e.text or "").replace("\xa0", " ")
        self.bold = e.get("font-weight") == "bold"
        self.italic = e.get("font-style") == "italic"
        self.size = num(e.get("font-size") or 11)


def merge_lines(texts):
    """Ghép các mảnh <text> PlantUML tách theo khoảng trắng thành từng dòng (theo baseline)."""
    rows = {}
    for t in texts:
        key = round(t.y * 2) / 2
        rows.setdefault(key, []).append(t)
    lines = []
    for y in sorted(rows):
        parts = sorted(rows[y], key=lambda t: t.x)
        s = ""
        prev_end = None
        for t in parts:
            if prev_end is not None and t.x - prev_end > 1.5 and not s.endswith(" ") and not t.s.startswith(" "):
                s += " "
            s += t.s
            prev_end = t.x + t.w
        lines.append({
            "y": y, "x": parts[0].x, "end": max(t.x + t.w for t in parts), "text": s,
            "bold": any(t.bold for t in parts), "size": parts[0].size,
        })
    return lines


class Page:
    def __init__(self):
        self.cells = []
        self.n = 0

    def nid(self, prefix="c"):
        self.n += 1
        return f"{prefix}{self.n}"

    def vertex(self, value, style, x, y, w, h, parent="1", cid=None):
        cid = cid or self.nid()
        c = ET.Element("mxCell", id=cid, value=value, style=style, vertex="1", parent=parent)
        ET.SubElement(c, "mxGeometry", x=f"{x:.2f}", y=f"{y:.2f}", width=f"{w:.2f}", height=f"{h:.2f}", **{"as": "geometry"})
        self.cells.append(c)
        return cid

    def edge(self, value, style, src_pt=None, tgt_pt=None, points=(), source=None, target=None,
             label_rel=0.0, label_off=None):
        cid = self.nid("e")
        attrs = dict(id=cid, value=value, style=style, edge="1", parent="1")
        if source:
            attrs["source"] = source
        if target:
            attrs["target"] = target
        c = ET.Element("mxCell", **attrs)
        g = ET.SubElement(c, "mxGeometry", relative="1", **{"as": "geometry"})
        if label_rel:
            g.set("x", f"{label_rel:.4f}")
        if src_pt:
            ET.SubElement(g, "mxPoint", x=f"{src_pt[0]:.2f}", y=f"{src_pt[1]:.2f}", **{"as": "sourcePoint"})
        if tgt_pt:
            ET.SubElement(g, "mxPoint", x=f"{tgt_pt[0]:.2f}", y=f"{tgt_pt[1]:.2f}", **{"as": "targetPoint"})
        if points:
            arr = ET.SubElement(g, "Array", **{"as": "points"})
            for px, py in points:
                ET.SubElement(arr, "mxPoint", x=f"{px:.2f}", y=f"{py:.2f}")
        if label_off:
            ET.SubElement(g, "mxPoint", x=f"{label_off[0]:.2f}", y=f"{label_off[1]:.2f}", **{"as": "offset"})
        self.cells.append(c)
        return cid

    def text(self, line, bold=None):
        b = line["bold"] if bold is None else bold
        w = line["end"] - line["x"] + 6
        h = line["size"] + 6
        st = ("text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=bottom;spacing=0;"
              f"{FONT}fontSize={line['size']:g};fontStyle={1 if b else 0};")
        return self.vertex(esc(line["text"]), st, line["x"], line["y"] + 3 - h, w, h)


def svg_size(root):
    vb = nums(root.get("viewBox"))
    return vb[2], vb[3]


# ----------------------------------------------------------------------------------------------- class
CLASS_SWIMLANE = ("swimlane;html=1;fontStyle=0;align=center;verticalAlign=top;childLayout=stackLayout;horizontal=1;"
                  "startSize={hh:.2f};horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=0;"
                  "marginBottom=0;whiteSpace=wrap;fillColor=#FFFFFF;swimlaneFillColor=#FFFFFF;" + BLACK + FONT +
                  "fontSize=11;rounded=0;spacingTop=2;")
CLASS_MEMBERS = ("text;html=1;strokeColor=none;fillColor=none;align=left;verticalAlign=top;spacingLeft=5;spacingRight=4;"
                 "spacingTop=0;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;" + FONT + "fontSize=11;")
CLASS_LINE = ("line;strokeWidth=1;fillColor=none;align=left;verticalAlign=middle;spacingTop=-1;spacingLeft=3;"
              "spacingRight=3;rotatable=0;labelPosition=right;points=[];portConstraint=eastwest;" + BLACK)
USES_EDGE = ("edgeStyle=none;html=1;rounded=0;dashed=1;dashPattern=6 6;endArrow=open;endFill=0;endSize=10;"
             + BLACK + FONT + "fontSize=11;labelBackgroundColor=none;")
LINE_H = 13.4  # một dòng chữ cỡ 11 trong draw.io (PlantUML chỉ 12.65)


def convert_class(svg_path):
    root = ET.parse(svg_path).getroot()
    page = Page()
    boxes = {}
    for g in root.iter(SVG + "g"):
        if g.get("class") != "entity":
            continue
        rect = g.find(SVG + "rect")
        x, y, w, h = (num(rect.get(k)) for k in ("x", "y", "width", "height"))
        seps = sorted(num(l.get("y1")) for l in g.findall(SVG + "line"))
        texts = [Text(t) for t in g.findall(SVG + "text")]
        stereo = [t for t in texts if t.italic]
        name = [t for t in texts if t.bold and not t.italic]
        members = [t for t in texts if not t.bold and not t.italic]
        hh = (seps[0] - y) if seps else h
        head = ""
        if stereo:
            head += f"<i>{esc(stereo[0].s)}</i><br>"
        head += f"<b>{esc(name[0].s if name else g.get('data-entity'))}</b>"
        cid = page.nid("cls")
        parent = page.vertex(head, CLASS_SWIMLANE.format(hh=hh), x, y, w, h, cid=cid)
        # Chia phần: giữa các đường kẻ ngang. Toạ độ con tính sẵn (viewer không chạy stackLayout).
        bounds = seps + [y + h]
        sections = []
        for i in range(len(seps)):
            top, bot = bounds[i], bounds[i + 1]
            rows = merge_lines([t for t in members if top < t.y < bot])
            sections.append((top, bot, rows))
        cur = hh
        multi = len(sections) > 1
        for i, (top, bot, rows) in enumerate(sections):
            body = "<br>".join(esc(r["text"]) for r in rows)
            sh = (bot - top) - (4 if multi else 0)
            sh = max(sh, len(rows) * LINE_H + 6)
            page.vertex(body, CLASS_MEMBERS, 0, cur, w, sh, parent=cid)
            cur += sh
            if i < len(sections) - 1:
                page.vertex("", CLASS_LINE, 0, cur, w, 8, parent=cid)
                cur += 8
        if cur > h:
            geo = page.cells[[c.get("id") for c in page.cells].index(parent)].find("mxGeometry")
            geo.set("height", f"{cur:.2f}")
            h = cur
        boxes[g.get("data-entity")] = (cid, x, y, w, h)

    for g in root.iter(SVG + "g"):
        if g.get("class") != "link":
            continue
        src = boxes[g.get("data-entity-1")]
        tgt = boxes[g.get("data-entity-2")]
        path = nums(g.find(SVG + "path").get("d"))
        pts = list(zip(path[0::2], path[1::2]))
        start = pts[0]
        # Các điểm nối giữa các đoạn cong (bỏ điểm điều khiển): mỗi đoạn C có 3 điểm, điểm cuối là điểm nối.
        joints = [pts[i] for i in range(3, len(pts), 3)]
        poly = g.find(SVG + "polygon")
        tip = tuple(nums(poly.get("points"))[0:2]) if poly is not None else joints[-1]
        waypoints = joints[:-1]

        def rel(p, b):
            _, bx, by, bw, bh = b
            return (min(1, max(0, (p[0] - bx) / bw)), min(1, max(0, (p[1] - by) / bh)))

        ex, ey = rel(start, src)
        nx, ny = rel(tip, tgt)
        st = USES_EDGE + (f"exitX={ex:.4f};exitY={ey:.4f};exitDx=0;exitDy=0;exitPerimeter=0;"
                          f"entryX={nx:.4f};entryY={ny:.4f};entryDx=0;entryDy=0;entryPerimeter=0;")
        label = ""
        off = None
        t = g.find(SVG + "text")
        if t is not None:
            tt = Text(t)
            label = esc(tt.s)
            line = [start] + waypoints + [tip]
            mid = polyline_mid(line)
            off = (tt.x + tt.w / 2 - mid[0], tt.y - 4 - mid[1])
        page.edge(label, st, points=waypoints, source=src[0], target=tgt[0], label_off=off)
    return page, svg_size(root)


def polyline_mid(pts):
    segs = [(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
    total = sum(math.dist(a, b) for a, b in segs)
    half = total / 2
    for a, b in segs:
        d = math.dist(a, b)
        if d >= half and d > 0:
            r = half / d
            return (a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r)
        half -= d
    return pts[-1]


# -------------------------------------------------------------------------------------------- sequence
LIFELINE = ("shape=umlLifeline;perimeter=lifelinePerimeter;html=1;container=0;dropTarget=0;collapsible=0;"
            "recursiveResize=0;outlineConnect=0;portConstraint=eastwest;"
            'newEdgeStyle={"edgeStyle":"elbowEdgeStyle","elbow":"vertical","curved":0,"rounded":0};'
            "fillColor=#FFFFFF;" + BLACK + FONT + "verticalAlign=top;")
MSG = ("edgeStyle=none;html=1;rounded=0;endSize=8;" + BLACK + FONT +
       "fontSize=11;align=left;verticalAlign=bottom;spacing=0;labelBackgroundColor=none;")
FRAME = ("shape=umlFrame;whiteSpace=wrap;html=1;pointerEvents=0;recursiveResize=0;container=0;collapsible=0;"
         "fillColor=none;" + BLACK + "strokeWidth=1.5;" + FONT + "fontSize=11;fontStyle=1;")
SEPARATOR = "edgeStyle=none;html=1;endArrow=none;startArrow=none;dashed=1;dashPattern=2 2;" + BLACK
DB_HEAD = ("shape=cylinder3;html=1;boundedLbl=1;backgroundOutline=1;size=7;fillColor=#FFFFFF;" + BLACK + FONT +
           "fontSize=11;verticalLabelPosition=bottom;verticalAlign=top;labelBackgroundColor=#FFFFFF;spacingTop=-2;")
ACTIVATION = "html=1;points=[];perimeter=orthogonalPerimeter;outlineConnect=0;fillColor=#FFFFFF;" + BLACK
NOTE = ("shape=note;size=10;whiteSpace=wrap;html=1;fillColor=#FFFFFF;" + BLACK + FONT +
        "fontSize=11;align=left;verticalAlign=top;spacingLeft=4;spacingTop=2;")


def bbox(vals):
    xs, ys = vals[0::2], vals[1::2]
    return min(xs), min(ys), max(xs), max(ys)


def convert_sequence(svg_path):
    root = ET.parse(svg_path).getroot()
    main = root.find(SVG + "g")
    page = Page()
    width, height = svg_size(root)

    lifelines = []  # (x, y1, y2)
    heads = []
    messages = []
    frames = {}
    tabs = []
    seps = []
    notes = []
    loose = []
    bars = []  # thanh kích hoạt
    for e in main:
        t = tag(e)
        cls = e.get("class") or ""
        if t == "g" and "participant-head" not in cls:
            for rr in e.findall(SVG + "rect"):
                if abs(num(rr.get("width")) - 10) < 0.01:
                    bars.append(tuple(num(rr.get(k)) for k in ("x", "y", "width", "height")))
        if t == "g" and e.find(SVG + "title") is not None and e.find(SVG + "line") is not None:
            l = e.find(SVG + "line")
            lifelines.append((num(l.get("x1")), num(l.get("y1")), num(l.get("y2"))))
        elif t == "g" and "participant-head" in cls:
            heads.append(e)
        elif t == "g" and cls == "message":
            messages.append(e)
        elif t == "rect" and "stroke-width:1.5" in (e.get("style") or ""):
            key = tuple(round(num(e.get(k)), 1) for k in ("x", "y", "width", "height"))
            frames[key] = key
        elif t == "rect" and abs(num(e.get("width")) - 10) < 0.01:
            bars.append(tuple(num(e.get(k)) for k in ("x", "y", "width", "height")))
        elif t == "path" and "stroke-width:1.5" in (e.get("style") or ""):
            tabs.append(bbox(nums(e.get("d"))))
        elif t == "path":
            v = nums(e.get("d"))
            if len(v) == 12:  # thân note: M + 5 L
                notes.append({"box": bbox(v), "texts": []})
        elif t == "line" and is_dashed(e):
            seps.append((num(e.get("x1")), num(e.get("x2")), num(e.get("y1"))))
        elif t == "text":
            loose.append(Text(e))

    # Lifeline.
    for hd in heads:
        txt = merge_lines([Text(t) for t in hd.findall(SVG + "text")])
        name = txt[0]["text"] if txt else ""
        rect = hd.find(SVG + "rect")
        ell = hd.find(SVG + "ellipse")
        paths = hd.findall(SVG + "path")
        if rect is not None:
            x, y, w, h = (num(rect.get(k)) for k in ("x", "y", "width", "height"))
            cx = x + w / 2
            extra = f"size={h:.2f};fontSize=12;fontStyle=1;spacingTop={max(0, (h - 16) / 2 - 2):.2f};whiteSpace=wrap;"
        elif ell is not None:
            cx = num(ell.get("cx"))
            y = num(ell.get("cy")) - num(ell.get("ry"))
            allv = [v for p in paths for v in nums(p.get("d"))]
            _, _, _, bottom = bbox(allv)
            w = 26
            x = cx - w / 2
            h = bottom - y
            extra = (f"participant=umlActor;size={h:.2f};fontSize=11;fontStyle=0;spacingTop={h - 2:.2f};"
                     "labelBackgroundColor=#FFFFFF;")
        else:
            # Database: lifeline không vẽ đầu (participant=none), hình trụ là ô con nằm trong lifeline để kéo
            # đi cùng nhau. Không dùng participant=cylinder vì hình trụ đọc nhầm `size` của lifeline.
            allv = [v for p in paths for v in nums(p.get("d"))]
            x0, y0, x1b, y1b = bbox(allv)
            x, y, w, h = x0, y0, x1b - x0, y1b - y0
            cx = x + w / 2
            ll = min(lifelines, key=lambda l: abs(l[0] - cx))
            lid = page.vertex("", LIFELINE + f"participant=none;container=1;size={h:.2f};", x, y, w, ll[2] - y)
            page.vertex(esc(name), DB_HEAD, 0, 0, w, h, parent=lid)
            continue
        ll = min(lifelines, key=lambda l: abs(l[0] - cx))
        page.vertex(esc(name), LIFELINE + extra, x, y, w, ll[2] - y)

    # Thanh kích hoạt.
    for x, y, w, h in bars:
        page.vertex("", ACTIVATION, x, y, w, h)

    # Khung alt/opt/loop/par (vẽ sau lifeline và thanh kích hoạt để chữ ở thẻ alt không bị che).
    frame_label = {}
    for tb in tabs:
        kw = [t for t in loose if t.bold and tb[0] <= t.x <= tb[2] and tb[1] <= t.y <= tb[3] + 2]
        if kw:
            frame_label[(round(tb[0], 1), round(tb[1], 1))] = (kw[0].s, tb[2] - tb[0], tb[3] - tb[1])
            loose.remove(kw[0])
    for (x, y, w, h) in sorted(frames.values(), key=lambda k: (k[1], k[0])):
        kw, tw, th = frame_label.get((x, y), ("", 50, 15))
        page.vertex(esc(kw), FRAME + f"width={tw:.2f};height={th:.2f};", x, y, w, h)

    for x1, x2, y in seps:
        page.edge("", SEPARATOR, src_pt=(x1, y), tgt_pt=(x2, y))

    # Message.
    for m in messages:
        lines = [(num(l.get("x1")), num(l.get("y1")), num(l.get("x2")), num(l.get("y2")), is_dashed(l))
                 for l in m.findall(SVG + "line")]
        body = [l for l in lines if abs(l[0] - l[2]) < 0.01 or abs(l[1] - l[3]) < 0.01]
        head = [l for l in lines if l not in body]
        poly = m.find(SVG + "polygon")
        dashed = any(l[4] for l in body)
        if poly is not None:
            pv = nums(poly.get("points"))
            tip = (pv[2], pv[3])
            arrow = "endArrow=block;endFill=1;"
        else:
            tip = (head[0][0], head[0][1]) if head else (body[-1][2], body[-1][3])
            arrow = "endArrow=open;endFill=0;"
        st = MSG + arrow + ("dashed=1;dashPattern=2 2;" if dashed else "")
        raw = [Text(t) for t in m.findall(SVG + "text")]
        numbers = [t for t in raw if re.fullmatch(r"\d+\.(\d+)?", t.s.strip())]
        texts = merge_lines([t for t in raw if t not in numbers])
        if numbers and texts:
            texts[0]["text"] = numbers[0].s.strip() + " " + texts[0]["text"]
            texts[0]["x"] = min(texts[0]["x"], numbers[0].x)
        elif numbers:
            texts = merge_lines(numbers)
        label = "<br>".join(esc(r["text"]) for r in texts)
        if len(body) >= 3:  # tự gọi chính mình
            a = body[0]
            b = body[1]
            src = (a[0], a[1])
            pts = [(a[2], a[1]), (b[2], b[3])]
            tgt = tip
            anchor, rel = src, -1
        else:
            a = body[0]
            ends = [(a[0], a[1]), (a[2], a[3])]
            far = max(ends, key=lambda p: math.dist(p, tip))
            src, tgt, pts = far, tip, []
            left_is_src = src[0] <= tgt[0]
            anchor = src if left_is_src else tgt
            rel = -1 if left_is_src else 1
        off = None
        if texts:
            tx = min(r["x"] for r in texts)
            ty = max(r["y"] for r in texts) + 3
            off = (tx - anchor[0], ty - anchor[1])
        page.edge(label, st, src_pt=src, tgt_pt=tgt, points=pts, label_rel=rel, label_off=off)

    # Note và chữ rời (điều kiện alt/else).
    for t in list(loose):
        for n in notes:
            x0, y0, x1, y1 = n["box"]
            if x0 <= t.x <= x1 and y0 <= t.y <= y1:
                n["texts"].append(t)
                loose.remove(t)
                break
    for n in notes:
        x0, y0, x1, y1 = n["box"]
        body = "<br>".join(esc(r["text"]) for r in merge_lines(n["texts"]))
        page.vertex(body, NOTE, x0, y0, x1 - x0, y1 - y0)
    for line in merge_lines(loose):
        page.text(line)
    return page, (width, height)


def diagram_xml(name, page, size, did):
    w, h = size
    d = ET.Element("diagram", id=did, name=name)
    model = ET.SubElement(d, "mxGraphModel", dx="1400", dy="900", grid="1", gridSize="10", guides="1",
                          tooltips="1", connect="1", arrows="1", fold="1", page="1", pageScale="1",
                          pageWidth=str(int(math.ceil(w + 20))), pageHeight=str(int(math.ceil(h + 20))),
                          math="0", shadow="0", background="#FFFFFF")
    root = ET.SubElement(model, "root")
    ET.SubElement(root, "mxCell", id="0")
    ET.SubElement(root, "mxCell", id="1", parent="0")
    for c in page.cells:
        root.append(c)
    return d
