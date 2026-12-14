"""Gom 36 cặp sơ đồ v2 thành file draw.io theo phân hệ: mỗi luồng chính 2 trang (Class, Sequence).

Chạy (sau render.ps1, vì đọc ảnh trong svg/): py -3 build_drawio.py
"""
import os
import re
import sys
import xml.etree.ElementTree as ET

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from svg2drawio import convert_class, convert_sequence, diagram_xml  # noqa: E402

MODULES = {
    "3.1": "3.1_Authentication", "3.2": "3.2_Account_Profile", "3.3": "3.3_CV_Analysis",
    "3.4": "3.4_AI_Mock_Interview", "3.5": "3.5_Mentor_Discovery", "3.6": "3.6_Booking_Customer",
    "3.7": "3.7_Booking_Mentor", "3.8": "3.8_Mentorship_Request", "3.9": "3.9_Subscription_Payment",
    "3.10": "3.10_Course_Learning", "3.11": "3.11_Cart_Checkout", "3.12": "3.12_Review_Report",
    "3.13": "3.13_Notification", "3.14": "3.14_Mentor_Profile", "3.15": "3.15_Course_Management_Mentor",
    "3.16": "3.16_Mentor_Finance", "3.17": "3.17_Moderation", "3.18": "3.18_Admin_Users_Mentors",
    "3.19": "3.19_Admin_Finance", "3.20": "3.20_Admin_Monitoring", "3.22": "3.22_Candidate_Profile",
    "3.23": "3.23_CV_Portfolio", "3.24": "3.24_Job_Posts_Applications", "3.25": "3.25_Partner_Companies",
    "3.26": "3.26_Company_Evaluation", "3.27": "3.27_AI_Quality_Loop", "3.28": "3.28_Learning_Path",
    "3.29": "3.29_Company_Practice", "3.30": "3.30_Mentor_Booking",
}


def main():
    v2 = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.abspath(__file__))
    out_dir = sys.argv[2] if len(sys.argv) > 2 else os.path.join(v2, "drawio")
    os.makedirs(out_dir, exist_ok=True)
    readme = open(os.path.join(v2, "README.md"), encoding="utf-8").read()
    flows = []
    for m in re.finditer(r"^\| (3\.\d+\.\d+) ([^|]+?) \|.*?\(png/(\S+?)_Class\.png\)", readme, re.M):
        flows.append((m.group(1), m.group(2).strip(), m.group(3)))
    by_module = {}
    for fid, title, uid in flows:
        mod = ".".join(fid.split(".")[:2])
        by_module.setdefault(mod, []).append((fid, title, uid))

    def key(fid):
        return [int(p) for p in fid.split(".")]

    written = []
    for mod in sorted(by_module, key=key):
        mxfile = ET.Element("mxfile", host="app.diagrams.net", type="device")
        for fid, title, uid in sorted(by_module[mod], key=lambda f: key(f[0])):
            page, size = convert_class(os.path.join(v2, "svg", f"{uid}_Class.svg"))
            mxfile.append(diagram_xml(f"{fid} {title} - Class", page, size, f"{uid}-class"))
            page, size = convert_sequence(os.path.join(v2, "svg", f"{uid}_Sequence.svg"))
            mxfile.append(diagram_xml(f"{fid} {title} - Sequence", page, size, f"{uid}-sequence"))
        path = os.path.join(out_dir, MODULES[mod] + ".drawio")
        ET.ElementTree(mxfile).write(path, encoding="utf-8", xml_declaration=False)
        written.append((path, len(by_module[mod])))
    for p, n in written:
        print(f"{os.path.basename(p)}: {n} luồng, {2 * n} trang")
    print(f"Tổng: {len(written)} file, {sum(n for _, n in written)} luồng")


if __name__ == "__main__":
    main()
