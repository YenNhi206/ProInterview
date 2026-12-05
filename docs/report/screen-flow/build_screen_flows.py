"""Sinh 6 file .drawio cho Report 3 muc 3.1.1 va anh PNG xem truoc (Pillow).

Chay: python docs/report/screen-flow/build_screen_flows.py
- File .drawio la ban chinh. Mo bang draw.io de chinh tay hoac xuat PNG chinh thuc.
- PNG do script ve lai tu cung toa do (khong qua draw.io CLI), chi de xem nhanh.
- Script kiem moi o man hinh co ten trong SCREEN_INVENTORY.md.

Quy uoc o: kind "s" = man hinh (vien lien, chu dam), "a" = hanh dong / modal
(vien net dut, chu nghieng), "h" = luc giac dich den sau dang nhap.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path
from xml.sax.saxutils import escape

HERE = Path(__file__).resolve().parent

# ---------- layout ----------
TOP = 20
DASH_W = 200
X0 = 300
COLW = 290
CW = 220
CH = 60
ROWH = 100
HDR = 34
GAP = 20  # nua khe giua hai hang
COLGAP = COLW - CW

ROLE_COLORS = {
    "admin": "#EFE6FA",
    "candidate": "#E3F4E6",
    "mentor": "#FDEEDC",
    "pmod": "#FCE6EB",
    "cmod": "#DDF3F0",
    "public": "#ECEFF4",
}


def R(cells, links=(), dash=True, cluster=None):
    """Mot hang. cells: (id, kind, label[, col]); links: nhan mui ten giua o lien tiep (None = khong noi)."""
    return {"cells": cells, "links": list(links), "dash": dash, "cluster": cluster}


# ====================================================================================
# 3.1.1.a Admin
# ====================================================================================
ADMIN = {
    "file": "3.1.1.a-admin",
    "role": "admin",
    "dash": ("Admin Dashboard", True),
    "rows": [
        R([("bk", "s", "Booking Management"), ("bkd", "s", "Booking Detail"), ("bka", "a", "Confirm Transfer /\nConfirm Refund / Update Status")],
          ["open", "act"], cluster="Operations"),
        R([("chk", "s", "Mentor Check-ins")]),
        R([("sup", "s", "Support"), ("supa", "a", "Resolve User Report")], ["open"]),
        R([("mapp", "s", "Mentor Applications"), ("mappa", "a", "Approve / Reject Mentor")], ["decide"]),
        R([("subp", "s", "Subscription Payments"), ("subpa", "a", "Manual Confirm Transfer")], ["confirm"],
          cluster="SePay Reconciliation"),
        R([("lpp", "s", "Learning Path Payments"), ("lppa", "a", "Confirm Transfer /\nCancel Path & Refund"), ("lppb", "a", "Confirm Refund Sent")],
          ["act", "refunded"]),
        R([("cpp", "s", "Company Practice Payments"), ("cppa", "a", "Confirm Transfer /\nCancel Package & Refund"), ("cppb", "a", "Resolve Flagged Round")],
          ["act", "flagged round"]),
        R([("crp", "s", "Course Payments"), ("crpa", "a", "Confirm Transfer\n(course / cart order)")], ["confirm"]),
        R([("pay", "s", "Payout Requests"), ("paya", "a", "Approve / Reject / Mark Paid\n(mentor · company)")], ["decide"],
          cluster="Finance"),
        R([("fin", "s", "Financial Overview\n(revenue by source)")]),
        R([("fop", "s", "Finance Operations"), ("fopa", "a", "Release Due Earnings /\nRefund Held Payment")], ["run"]),
        R([("trx", "s", "Transactions")]),
        R([("usr", "s", "User Management"), ("usrd", "s", "User Detail"), ("usra", "a", "Lock / Unlock · Change Role\n· Close Account")],
          ["open", "act"], cluster="Users & Partners"),
        R([("co", "s", "Companies"), ("cod", "s", "Company Detail"), ("coa", "a", "Invite Company Moderator /\nRevoke Invite"),
           ("cob", "a", "Suspend / Reactivate")], ["create / open", "invite", None]),
        R([("mt", "s", "Mentor Management"), ("mtd", "s", "Mentor Detail"), ("mta", "a", "Approve Price Change /\nSet Commission / Suspend")],
          ["open", "decide"]),
        R([("aic", "s", "AI Interview Content\n(interview metrics)")], cluster="Content & Reports"),
        R([("rev", "s", "Reviews"), ("reva", "a", "Hide / Show Review")], ["moderate"]),
        R([("ana", "s", "Analytics")]),
        R([("aud", "s", "Audit Log")]),
        R([("prof", "s", "Profile")], cluster="Account"),
        R([("set", "s", "Settings")]),
    ],
    "edges": [
        ("chk", "bkd", "open"),
        ("cod", "cob", "suspend"),
    ],
}

# ====================================================================================
# 3.1.1.b Candidate
# ====================================================================================
CANDIDATE = {
    "file": "3.1.1.b-candidate",
    "role": "candidate",
    "dash": ("Candidate Navbar\n& Account Menu", False),
    "rows": [
        # CV
        R([("hub", "s", "CV Analysis Hub"), ("cva", "s", "CV Analysis (JD / Field)"), ("res", "s", "Analysis Result")],
          ["select mode", "analyze"], cluster="CV"),
        R([("bf", "s", "Best-fit CV", 1)], [], dash=False),
        R([("vault", "s", "CV Vault"), ("edit", "s", "CV Editor"), ("edita", "a", "Apply AI Suggestions /\nDownload PDF")],
          ["edit", "improve"]),
        R([("his", "s", "Analysis History")]),
        # Interview
        R([("int", "s", "AI Interview Setup"), ("cam", "a", "Camera Consent"), ("room", "s", "AI Interview Room"),
           ("fb", "s", "Interview Feedback"), ("rep", "a", "Report Question / Score")],
          ["start", "allow / skip", "finish", "report"], cluster="AI Interview"),
        R([("trial", "s", "Trial Interview"), ("tdone", "s", "Trial Done", 3)], [None]),
        # Jobs
        R([("jobs", "s", "Job List"), ("job", "s", "Job Detail"), ("apply", "a", "Apply (CV + consent)"),
           ("apps", "s", "My Applications"), ("wd", "a", "Withdraw")],
          ["select", "apply", "submitted", "withdraw"], cluster="Jobs & Company Practice"),
        R([("mp", "s", "My Practice Packages"), ("pd", "s", "Practice Detail"), ("book", "a", "Book Round"),
           ("pmr", "s", "Practice Meeting Room"), ("buy", "a", "Buy Practice Package\n(CV + consent)")],
          ["open", "book", "join", None]),
        R([("pr", "s", "Pricing (Pro / Elite)"), ("co", "s", "Checkout", 2), ("ok", "s", "Payment Success"),
           ("next", "a", "Continue to Session / Path /\nPackage / Course / Dashboard")],
          [None, "transfer confirmed", "continue"], cluster="Payment (bank transfer QR · SePay)"),
        # Mentorship
        R([("ml", "s", "Mentor List"), ("mpf", "s", "Mentor Profile"), ("bs", "s", "Book Session")],
          ["select", "book"], cluster="Mentorship & Learning Path"),
        R([("req", "s", "Mentorship Requests"), ("post", "a", "Post Open Request\n(goals · optional job)"), ("rd", "s", "Request Detail"),
           ("sel", "a", "Select Mentor Offer"), ("asm", "a", "Join 0 VND\nAssessment Session")],
          ["post", "offers", "select", "scheduled"]),
        R([("lps", "s", "My Learning Paths"), ("lpd", "s", "Learning Path Detail"), ("lpa", "a", "Accept /\nRequest Revision")],
          ["open", "review"]),
        R([("lpb", "a", "Book Path Session", 1), ("lpc", "a", "Pay Supplementary Session\n(after retake not passed)", 2)], [None], dash=False),
        R([("mb", "s", "My Bookings"), ("sd", "s", "Session Detail"), ("mr", "s", "Meeting Room"), ("rv", "s", "Mentor Review")],
          ["open", "join", "rate"]),
        R([("sda", "a", "Cancel Booking /\nReport Mentor No-show", 1)], [], dash=False),
        # Courses
        R([("cc", "s", "Course Catalog"), ("cd", "s", "Course Detail"), ("cart", "s", "Cart"), ("myc", "s", "My Courses"),
           ("cl", "s", "Course Learning")],
          ["select", "add to cart", "paid (QR)", "learn"], cluster="Courses"),
        # Account
        R([("dash", "s", "Candidate Dashboard\n(recommendations)")], cluster="Account"),
        R([("prof", "s", "Profile"), ("men", "a", "Become a Mentor\n(admin review)")], ["apply"]),
        R([("set", "s", "Settings"), ("seta", "a", "Resend Verification Email /\nClose Account")], ["act"]),
        R([("ph", "s", "Payment History")]),
        R([("noti", "a", "Notifications (dropdown)")]),
    ],
    "edges": [
        ("hub", "bf", "best fit"),
        ("bf", "cva", "analyze JD"),
        ("bf", "vault", "open vault"),
        ("his", "res", "open"),
        ("trial", "room", "start"),
        ("room", "tdone", "trial ends"),
        ("job", "int", "practice with AI\n(<= 2 company questions)"),
        ("job", "buy", "buy package"),
        ("buy", "co", "pay"),
        ("pd", "co", "pay"),
        ("pr", "co", "subscribe"),
        ("bs", "co", "pay"),
        ("sd", "sda", "act"),
        ("ml", "req", "post request"),
        ("asm", "sd", "open"),
        ("rd", "lps", "path proposed"),
        ("lpa", "co", "accept & pay"),
        ("lpd", "lpb", "book"),
        ("lpb", "sd", "open"),
        ("lpd", "lpc", "pay"),
    ],
}

# ====================================================================================
# 3.1.1.c Mentor
# ====================================================================================
MENTOR = {
    "file": "3.1.1.c-mentor",
    "role": "mentor",
    "dash": ("Mentor Dashboard", True),
    "rows": [
        R([("sch", "s", "Schedule & Availability"), ("scha", "a", "Set Weekly Slots /\nBlock Dates")], ["set"]),
        R([("req", "s", "Mentee Requests"), ("rqd", "s", "Mentee Request Detail"), ("off", "a", "Send / Withdraw Offer"),
           ("asm", "a", "Schedule 0 VND\nAssessment Session")],
          ["open", "offer", "candidate selects"]),
        R([("lps", "s", "Learning Paths"), ("lpe", "s", "Learning Path Editor"), ("lpa", "a", "Propose Path\n(>= 1 session · package price)")],
          ["new / open", "propose"]),
        R([("md", "s", "Meeting Detail"), ("room", "s", "Meeting Room"), ("sf", "s", "Session Feedback"),
           ("out", "a", "Record Outcome\n(scores 0-5 · passed / not passed)"), ("rt", "a", "Free Retake Session\n(1st not passed)")],
          ["join", "ended", "record", "not passed"]),
        R([("mda", "a", "Reschedule (>= 24h before)\n/ Cancel"), ("sup", "a", "Propose Paid\nSupplementary Session", 3)], [None], dash=False),
        R([("cm", "s", "Course Management"), ("ce", "s", "Course Editor"), ("cea", "a", "Submit for Review")],
          ["create / edit", "submit"]),
        R([("fin", "s", "Finance"), ("fina", "a", "Request Payout /\nRequest Price Change")], ["request"]),
        R([("ana", "s", "Analytics")]),
        R([("rev", "s", "Reviews")]),
        R([("prof", "s", "Profile")]),
        R([("set", "s", "Settings")]),
        R([("noti", "a", "Notifications (dropdown)")]),
    ],
    "edges": [
        ("asm", "lpe", "build path"),
        ("asm", "room", "join"),
        ("md", "mda", "act"),
        ("out", "sup", "retake not passed"),
    ],
}

# ====================================================================================
# 3.1.1.d Platform Moderator
# ====================================================================================
PMOD = {
    "file": "3.1.1.d-platform-moderator",
    "role": "pmod",
    "dash": ("Platform Moderator\nWorkspace (sidebar)", False),
    "rows": [
        R([("q", "s", "Moderation Queue"), ("qi", "s", "Queue Item"), ("cl", "a", "Claim"), ("rs", "a", "Dismiss / Edit /\nOverride Score")],
          ["open", "claim", "resolve"]),
        R([("qb", "s", "Question Bank"), ("qba", "a", "Edit / Approve / Deprecate\n(bulk)")], ["decide"]),
        R([("cq", "s", "Company Questions\n(tier 2 review)"), ("cqa", "a", "Approve / Reject (bulk)")], ["decide"]),
        R([("jr", "s", "Job Post Reports"), ("jra", "a", "Hide / Show Job Post")], ["moderate"]),
        R([("rb", "s", "Rubric Review"), ("rba", "a", "AI Pre-review"), ("rbb", "a", "Approve / Return")], ["check", "decide"]),
        R([("ql", "s", "AI Quality Dashboard\n(by prompt version)")]),
        R([("ai", "s", "AI Improvements"), ("bt", "a", "Run Backtest"), ("ad", "a", "Approve / Reject"), ("rbk", "a", "Rollback")],
          ["test", "decide", "if worse"]),
        R([("cr", "s", "Course Review"), ("cra", "a", "Approve / Reject / Archive")], ["decide"]),
        R([("prof", "s", "Profile")]),
        R([("set", "s", "Settings")]),
    ],
    "edges": [],
}

# ====================================================================================
# 3.1.1.e Company Moderator
# ====================================================================================
CMOD = {
    "file": "3.1.1.e-company-moderator",
    "role": "cmod",
    "dash": ("Company Overview", True),
    "rows": [
        R([("iq", "s", "Interview Questions"), ("gen", "a", "AI Generate /\nUpload File"), ("t1", "a", "Approve / Reject\n(tier 1)"),
           ("t2", "a", "Sent to Platform\nModerator (tier 2)")],
          ["add", "review", "approved"]),
        R([("rb", "s", "Rubrics"), ("rbe", "a", "Create / Edit Rubric"), ("rbs", "a", "Submit for Review")], ["edit", "submit"]),
        R([("jp", "s", "Job Posts"), ("ppe", "s", "Practice Program Editor"), ("ppa", "a", "Rounds · Price · Slots\n/ Copy from Job"),
           ("ppo", "a", "Open for Sale")],
          ["practice", "configure", "enable"]),
        R([("jpa", "a", "Create / Edit /\nChange Status", 1)], [], dash=False),
        R([("ap", "s", "Applications"), ("apd", "s", "Application Detail"), ("apa", "a", "Change Application Status")],
          ["open", "update"]),
        R([("pp", "s", "Practice Packages"), ("ppd", "s", "Practice Package Detail"), ("pmr", "s", "Company Practice\nMeeting Room"),
           ("out", "a", "Record Round Outcome (rubric)\n/ Mark Candidate No-show")],
          ["open", "join round", "ended"]),
        R([("gl", "a", "Create / Regenerate\nGuest Link", 1), ("gmr", "s", "Guest Practice\nMeeting Room", 2)], ["guest joins"], dash=False),
        R([("pf", "s", "Practice Finance"), ("pfa", "a", "Set Payout Account"), ("pfb", "a", "Request Payout")], ["set", "withdraw"]),
        R([("prof", "s", "Profile")]),
        R([("set", "s", "Settings")]),
    ],
    "edges": [
        ("jp", "jpa", "act"),
        ("ppd", "gl", "guest"),
    ],
}

# ====================================================================================
# 3.1.1.f Public & Authentication
# ====================================================================================
PUBLIC = {
    "file": "3.1.1.f-public-auth",
    "role": "public",
    "bus_from": "redir",
    "dash": ("Home", True),
    "rows": [
        R([("info", "s", "About · Blog · Terms · Privacy")], cluster="Public pages"),
        R([("brw", "s", "Mentor List · Course Catalog\n· Job List")]),
        R([("tool", "s", "CV Analysis Hub\n· AI Interview Setup")]),
        R([("pr", "s", "Pricing"), ("lr", "a", "Login Required\n(guarded action or route)")], ["subscribe"]),
        R([("login", "s", "Login"), ("redir", "a", "Redirect by Role"), ("hc", "h", "→ Candidate Home\n(/ or ?redirect)", 3)],
          ["sign in\n(email / Google)", None], cluster="Authentication"),
        R([("reg", "s", "Register"), ("sent", "a", "Verification Email Sent"), ("ve", "s", "Verify Email"), ("hm", "h", "→ Mentor Dashboard", 3)],
          ["submit", "open link", None]),
        R([("fp", "s", "Forgot Password"), ("rs", "a", "Reset Email Sent"), ("rp", "s", "Reset Password"), ("ha", "h", "→ Admin Dashboard", 3)],
          ["send", "open link", None], dash=False),
        R([("cia", "s", "Company Invite Accept"), ("ciaa", "a", "Create Account /\nSign In"), ("hp", "h", "→ Platform Moderator\nQueue", 3)],
          ["accept", None], dash=False),
        R([("hco", "h", "→ Company Overview", 3)], [], dash=False),
    ],
    "edges": [
        ("brw", "lr", "book / buy / apply"),
        ("tool", "lr", "analyze / start"),
        ("lr", "login", "redirect"),
        ("redir", "hc", "customer"),
        ("redir", "hm", "mentor"),
        ("redir", "ha", "admin"),
        ("redir", "hp", "moderator"),
        ("redir", "hco", "company_moderator"),
        ("reg", "login", "registered"),
        ("ve", "login", "sign in"),
        ("login", "fp", "forgot"),
        ("rp", "login", "done"),
        ("ciaa", "hco", "accepted"),
    ],
}

DIAGRAMS = [ADMIN, CANDIDATE, MENTOR, PMOD, CMOD, PUBLIC]


# ====================================================================================
# layout engine
# ====================================================================================
class Layout:
    def __init__(self, d):
        self.d = d
        self.cells = {}  # id -> dict(x,y,w,h,kind,label,row,col)
        self.headers = []
        self.row_y = []
        y = TOP
        for ri, row in enumerate(d["rows"]):
            if row["cluster"]:
                self.headers.append((row["cluster"], y + 4))
                y += HDR
            self.row_y.append(y)
            col = 0
            for c in row["cells"]:
                cid, kind, label = c[0], c[1], c[2]
                if len(c) > 3:
                    col = c[3]
                self.cells[cid] = dict(id=cid, x=X0 + col * COLW, y=y, w=CW, h=CH, kind=kind, label=label, row=ri, col=col)
                col += 1
            y += ROWH
        self.height = self.row_y[-1] + CH - TOP
        self.dash = dict(x=0, y=TOP, w=DASH_W, h=self.height, kind="dash", label=d["dash"][0])
        self.width = max(c["x"] + c["w"] for c in self.cells.values()) + 40
        self.total_h = self.row_y[-1] + CH + 40
        self.gap_use = {}
        self.ch_use = {}
        self.stub_use = {}
        self.edges = []
        self._build_edges()

    # offsets so parallel segments in the same gap/channel do not overlap
    def _off(self, store, key, step=7):
        n = store.get(key, 0)
        store[key] = n + 1
        if n == 0:
            return 0
        k = (n + 1) // 2
        return step * k * (1 if n % 2 else -1)

    def _row_cells(self, ri):
        return [c for c in self.cells.values() if c["row"] == ri]

    def _stub(self, c, gap):
        """Lech diem noi tren / duoi o de cac duong dung chung mot khe (cot, khe) khong chong nhau."""
        return self._off(self.stub_use, (c["col"], gap), 40)

    def _route(self, s, t):
        """Tra ve (exit, entry, points). exit / entry la ti le tren o (draw.io), points la toa do tuyet doi."""
        sx, sy, sw, sh = s["x"], s["y"], s["w"], s["h"]
        tx, ty, tw, th = t["x"], t["y"], t["w"], t["h"]
        scy, tcy = sy + sh / 2, ty + th / 2
        rs, rt, cs, ct = s["row"], t["row"], s["col"], t["col"]

        # re nhanh toi luc giac: bus doc trong khe cot ben trai dich, vao canh trai
        if s["id"] == self.d.get("bus_from") and t["kind"] == "h" and ct > cs and rs != rt:
            xc = tx - COLGAP / 2 + self._off(self.ch_use, ("bus", ct), 6)
            return (1, 0.5), (0, 0.5), [(sx + sw, scy), (xc, scy), (xc, tcy), (tx, tcy)], "last"

        if rs == rt:
            lo, hi = sorted((cs, ct))
            between = [c for c in self._row_cells(rs) if lo < c["col"] < hi]
            if not between:
                if ct > cs:
                    return (1, 0.5), (0, 0.5), [(sx + sw, scy), (tx, tcy)], "mid"
                return (0, 0.5), (1, 0.5), [(sx, scy), (tx + tw, tcy)], "mid"
            so, to = self._stub(s, rs - 1), self._stub(t, rs - 1)
            scx, tcx = sx + sw / 2 + so, tx + tw / 2 + to
            yg = sy - GAP + self._off(self.gap_use, ("g", rs - 1))
            return (0.5 + so / sw, 0), (0.5 + to / tw, 0), [(scx, sy), (scx, yg), (tcx, yg), (tcx, ty)], "long"

        up = rt < rs
        sgap = rs - 1 if up else rs          # khe ngay tren / duoi o nguon
        tgap = rt if up else rt - 1          # khe ngay duoi / tren o dich
        adjacent = abs(rt - rs) == 1
        if adjacent and cs == ct:
            o = self._stub(s, sgap)
            so = to = o
        else:
            so, to = self._stub(s, sgap), self._stub(t, tgap)
        scx, tcx = sx + sw / 2 + so, tx + tw / 2 + to
        if up:
            ex, en = (0.5 + so / sw, 0), (0.5 + to / tw, 1)
            p0, pn = (scx, sy), (tcx, ty + th)
            y1 = sy - GAP
            y2 = ty + th + GAP
        else:
            ex, en = (0.5 + so / sw, 1), (0.5 + to / tw, 0)
            p0, pn = (scx, sy + sh), (tcx, ty)
            y1 = sy + sh + GAP
            y2 = ty - GAP
        if adjacent:
            if abs(scx - tcx) < 1:
                return ex, en, [p0, pn], "mid"
            y1 += self._off(self.gap_use, ("g", sgap))
            return ex, en, [p0, (scx, y1), (tcx, y1), pn], "long"
        y1 += self._off(self.gap_use, ("g", sgap))
        y2 += self._off(self.gap_use, ("g", tgap))
        xc = tx - COLGAP / 2 if ct > cs else tx + tw + COLGAP / 2
        xc += self._off(self.ch_use, ("c", round(xc)))
        return ex, en, [p0, (scx, y1), (xc, y1), (xc, y2), (tcx, y2), pn], "long"

    def _build_edges(self):
        d = self.d
        for ri, row in enumerate(d["rows"]):
            ids = [c[0] for c in row["cells"]]
            if row["dash"]:
                first = self.cells[ids[0]]
                cy = first["y"] + CH / 2
                self.edges.append(dict(src="dash", dst=ids[0], label="",
                                       exit=(1, (cy - self.dash["y"]) / self.dash["h"]), entry=(0, 0.5),
                                       pts=[(DASH_W, cy), (first["x"], cy)], lpos="mid"))
            for i, lab in enumerate(row["links"]):
                if lab is None or i + 1 >= len(ids):
                    continue
                self._edge(ids[i], ids[i + 1], lab)
        for a, b, lab in d["edges"]:
            self._edge(a, b, lab)

    def _edge(self, a, b, lab):
        s, t = self.cells[a], self.cells[b]
        ex, en, pts, lpos = self._route(s, t)
        self.edges.append(dict(src=a, dst=b, label=lab, exit=ex, entry=en, pts=pts, lpos=lpos))


# ====================================================================================
# drawio writer
# ====================================================================================
STYLE = {
    "s": "rounded=1;arcSize=12;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#333333;strokeWidth=1.5;fontStyle=1;fontSize=12;fontColor=#1F2328;",
    "a": "rounded=1;arcSize=24;whiteSpace=wrap;html=1;fillColor=#F8F9FA;strokeColor=#8A8F98;dashed=1;dashPattern=4 3;fontStyle=2;fontSize=12;fontColor=#1F2328;",
    "h": "shape=hexagon;perimeter=hexagonPerimeter2;size=0.12;whiteSpace=wrap;html=1;strokeColor=#333333;strokeWidth=1.5;fontStyle=1;fontSize=12;fontColor=#1F2328;fillColor={fill};",
    "dash": "rounded=1;arcSize=4;whiteSpace=wrap;html=1;strokeColor=#333333;strokeWidth=2;fontStyle=1;fontSize=14;fontColor=#1F2328;fillColor={fill};",
    "hdr": "text;html=1;align=left;verticalAlign=middle;fontStyle=1;fontSize=13;fontColor=#5B6270;",
}
EDGE_STYLE = ("edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;html=1;endArrow=block;endFill=1;endSize=6;"
              "strokeColor=#3A3F47;strokeWidth=1.2;fontSize=10;fontColor=#3A3F47;labelBackgroundColor=#FFFFFF;"
              "exitX={ex};exitY={ey};exitDx=0;exitDy=0;entryX={nx};entryY={ny};entryDx=0;entryDy=0;")


def val(label):
    return escape(label).replace("\n", "&lt;br&gt;").replace('"', "&quot;")


def to_drawio(L: Layout) -> str:
    d = L.d
    fill = ROLE_COLORS[d["role"]]
    out = []
    out.append('<mxfile host="app.diagrams.net" type="device">')
    out.append(f'  <diagram id="{d["file"]}" name="{d["file"]}">')
    out.append(f'    <mxGraphModel dx="1600" dy="1000" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" '
               f'fold="1" page="1" pageScale="1" pageWidth="{int(L.width) + 40}" pageHeight="{int(L.total_h) + 40}" math="0" shadow="0">')
    out.append("      <root>")
    out.append('        <mxCell id="0" />')
    out.append('        <mxCell id="1" parent="0" />')
    ds = L.dash
    out.append(f'        <mxCell id="dash" value="{val(ds["label"])}" style="{STYLE["dash"].format(fill=fill)}" vertex="1" parent="1">'
               f'<mxGeometry x="{ds["x"]}" y="{ds["y"]}" width="{ds["w"]}" height="{ds["h"]}" as="geometry" /></mxCell>')
    for i, (text, y) in enumerate(L.headers):
        out.append(f'        <mxCell id="hdr{i}" value="{val(text)}" style="{STYLE["hdr"]}" vertex="1" parent="1">'
                   f'<mxGeometry x="{X0}" y="{y}" width="700" height="24" as="geometry" /></mxCell>')
    for cid, c in L.cells.items():
        st = STYLE[c["kind"]].format(fill=fill)
        out.append(f'        <mxCell id="{cid}" value="{val(c["label"])}" style="{st}" vertex="1" parent="1">'
                   f'<mxGeometry x="{c["x"]}" y="{c["y"]}" width="{c["w"]}" height="{c["h"]}" as="geometry" /></mxCell>')
    for i, e in enumerate(L.edges):
        st = EDGE_STYLE.format(ex=e["exit"][0], ey=round(e["exit"][1], 4), nx=e["entry"][0], ny=e["entry"][1])
        inner = e["pts"][1:-1]
        lx = 'x="0.7" ' if e.get("lpos") == "last" else ""
        pts = ""
        if inner:
            pts = '<Array as="points">' + "".join(f'<mxPoint x="{round(x, 1)}" y="{round(y, 1)}" />' for x, y in inner) + "</Array>"
        out.append(f'        <mxCell id="e{i}" value="{val(e["label"])}" style="{st}" edge="1" parent="1" source="{e["src"]}" target="{e["dst"]}">'
                   f'<mxGeometry {lx}relative="1" as="geometry">{pts}</mxGeometry></mxCell>')
    out.append("      </root>")
    out.append("    </mxGraphModel>")
    out.append("  </diagram>")
    out.append("</mxfile>")
    return "\n".join(out) + "\n"


# ====================================================================================
# PNG preview (Pillow)
# ====================================================================================
def to_png(L: Layout, path: Path, scale=1.5):
    from PIL import Image, ImageDraw, ImageFont

    fonts_dir = Path("C:/Windows/Fonts")

    def font(name, size):
        try:
            return ImageFont.truetype(str(fonts_dir / name), int(size * scale))
        except OSError:
            return ImageFont.load_default()

    F = {"b": font("arialbd.ttf", 12), "i": font("ariali.ttf", 12), "r": font("arial.ttf", 10),
         "dash": font("arialbd.ttf", 14), "hdr": font("arialbd.ttf", 13)}
    W, H = int(L.width * scale), int(L.total_h * scale)
    img = Image.new("RGB", (W, H), "white")
    dr = ImageDraw.Draw(img)
    S = lambda v: v * scale  # noqa: E731
    fill = ROLE_COLORS[L.d["role"]]

    def wrap(text, f, maxw):
        lines = []
        for para in text.split("\n"):
            words, cur = para.split(" "), ""
            for w in words:
                t = (cur + " " + w).strip()
                if dr.textlength(t, font=f) <= maxw or not cur:
                    cur = t
                else:
                    lines.append(cur)
                    cur = w
            lines.append(cur)
        return lines

    def center_text(c, text, f, color="#1F2328"):
        x, y, w, h = S(c["x"]), S(c["y"]), S(c["w"]), S(c["h"])
        lines = wrap(text, f, w - S(14))
        lh = f.size * 1.2
        ty = y + (h - lh * len(lines)) / 2
        for ln in lines:
            tw = dr.textlength(ln, font=f)
            dr.text((x + (w - tw) / 2, ty), ln, font=f, fill=color)
            ty += lh

    def dashed_rrect(x0, y0, x1, y1, r, color, dash=7, gap=5, width=2):
        import math
        pts = []
        corners = [(x1 - r, y0 + r, -90, 0), (x1 - r, y1 - r, 0, 90), (x0 + r, y1 - r, 90, 180), (x0 + r, y0 + r, 180, 270)]
        for cx, cy, a0, a1 in corners:
            for k in range(9):
                a = math.radians(a0 + (a1 - a0) * k / 8)
                pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        pts.append(pts[0])
        on, acc = True, 0.0
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            seg = math.hypot(bx - ax, by - ay)
            pos = 0.0
            while pos < seg:
                left = (dash if on else gap) - acc
                step = min(left, seg - pos)
                if on:
                    t0, t1 = pos / seg, (pos + step) / seg
                    dr.line([(ax + (bx - ax) * t0, ay + (by - ay) * t0), (ax + (bx - ax) * t1, ay + (by - ay) * t1)], fill=color, width=width)
                pos += step
                acc += step
                if acc >= (dash if on else gap) - 1e-6:
                    on, acc = not on, 0.0

    # dashboard column
    ds = L.dash
    dr.rounded_rectangle([S(ds["x"]), S(ds["y"]), S(ds["x"] + ds["w"]), S(ds["y"] + ds["h"])], radius=S(12), fill=fill, outline="#333333", width=int(S(2)))
    center_text(ds, ds["label"], F["dash"])
    for text, y in L.headers:
        dr.text((S(X0), S(y + 3)), text, font=F["hdr"], fill="#5B6270")

    # edges first
    for e in L.edges:
        pts = [(S(x), S(y)) for x, y in e["pts"]]
        dr.line(pts, fill="#3A3F47", width=max(1, int(S(1.2))), joint="curve")
        (ax, ay), (bx, by) = pts[-2], pts[-1]
        import math
        ang = math.atan2(by - ay, bx - ax)
        L_, Wd = S(8), S(4)
        p1 = (bx - L_ * math.cos(ang) + Wd * math.sin(ang), by - L_ * math.sin(ang) - Wd * math.cos(ang))
        p2 = (bx - L_ * math.cos(ang) - Wd * math.sin(ang), by - L_ * math.sin(ang) + Wd * math.cos(ang))
        dr.polygon([(bx, by), p1, p2], fill="#3A3F47")

    # nodes
    for c in L.cells.values():
        x0, y0, x1, y1 = S(c["x"]), S(c["y"]), S(c["x"] + c["w"]), S(c["y"] + c["h"])
        if c["kind"] == "s":
            dr.rounded_rectangle([x0, y0, x1, y1], radius=S(8), fill="#FFFFFF", outline="#333333", width=int(S(1.5)))
            center_text(c, c["label"], F["b"])
        elif c["kind"] == "a":
            dr.rounded_rectangle([x0, y0, x1, y1], radius=S(14), fill="#F8F9FA")
            dashed_rrect(x0, y0, x1, y1, S(14), "#8A8F98", dash=S(4), gap=S(3), width=max(1, int(S(1))))
            center_text(c, c["label"], F["i"])
        else:
            k = (x1 - x0) * 0.12
            my = (y0 + y1) / 2
            dr.polygon([(x0 + k, y0), (x1 - k, y0), (x1, my), (x1 - k, y1), (x0 + k, y1), (x0, my)], fill=fill, outline="#333333", width=int(S(1.5)))
            center_text(c, c["label"], F["b"])

    # edge labels on top
    for e in L.edges:
        if not e["label"]:
            continue
        pts = [(S(x), S(y)) for x, y in e["pts"]]
        segs = list(zip(pts, pts[1:]))
        if e.get("lpos") == "last":
            (ax, ay), (bx, by) = segs[-1]
        else:
            (ax, ay), (bx, by) = max(segs, key=lambda sg: abs(sg[1][0] - sg[0][0]) + abs(sg[1][1] - sg[0][1]))
        mx, my = (ax + bx) / 2, (ay + by) / 2
        lines = e["label"].split("\n")
        f = F["r"]
        lh = f.size * 1.15
        tw = max(dr.textlength(ln, font=f) for ln in lines)
        th = lh * len(lines)
        dr.rectangle([mx - tw / 2 - 3, my - th / 2 - 1, mx + tw / 2 + 3, my + th / 2 + 1], fill="#FFFFFF")
        ty = my - th / 2
        for ln in lines:
            w = dr.textlength(ln, font=f)
            dr.text((mx - w / 2, ty), ln, font=f, fill="#3A3F47")
            ty += lh
    img.save(path, optimize=True)


# ====================================================================================
# inventory cross-check
# ====================================================================================
def inventory_names() -> set[str]:
    text = (HERE / "SCREEN_INVENTORY.md").read_text(encoding="utf-8")
    names = set()
    for line in text.splitlines():
        cols = [c.strip() for c in line.split("|")]
        if len(cols) > 3 and cols[1] and cols[1] not in ("Role", ":-----") and not cols[1].startswith(":"):
            for n in cols[2].split(", "):
                names.add(n.strip())
    return names


def cell_names(label: str) -> list[str]:
    first = label.replace("\n", " ")
    first = re.sub(r"\s*\((?!JD / Field|Pro / Elite).*\)$", "", first).strip()
    if first.startswith("Pricing"):
        first = "Pricing"
    return [p.strip() for p in first.split(" · ")]


def main():
    inv = inventory_names()
    missing, counts = [], {}
    for d in DIAGRAMS:
        L = Layout(d)
        (HERE / f"{d['file']}.drawio").write_text(to_drawio(L), encoding="utf-8")
        if "--no-png" not in sys.argv:
            to_png(L, HERE / f"{d['file']}.png")
        screens = set()
        if d["dash"][1]:
            screens.update(cell_names(d["dash"][0]))
        for c in L.cells.values():
            if c["kind"] == "s":
                screens.update(cell_names(c["label"]))
        counts[d["file"]] = sorted(screens)
        for n in screens:
            if n not in inv:
                missing.append((d["file"], n))
    for f, names in counts.items():
        print(f"{f}: {len(names)} screens")
        print("   " + "; ".join(names))
    if missing:
        print("\nNOT IN INVENTORY:")
        for f, n in missing:
            print(f"  {f}: {n}")
        sys.exit(1)
    print("\nOK: every screen cell is listed in SCREEN_INVENTORY.md")


if __name__ == "__main__":
    main()
