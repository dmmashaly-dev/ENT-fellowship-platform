#!/usr/bin/env python3
"""Extract text and embedded raster images from the source PDF with page references."""
import argparse, json
from pathlib import Path
import fitz

p=argparse.ArgumentParser()
p.add_argument("pdf")
p.add_argument("--out",default="extracted")
a=p.parse_args()
out=Path(a.out); images=out/"images"; images.mkdir(parents=True,exist_ok=True)
doc=fitz.open(a.pdf); pages=[]; seen=set()
for n,page in enumerate(doc,1):
    pages.append({"page":n,"text":page.get_text("text",sort=True).strip()})
    for item in page.get_images(full=True):
        xref=item[0]
        if xref in seen: continue
        seen.add(xref)
        info=doc.extract_image(xref); ext=info.get("ext","png")
        (images/f"img_{xref}.{ext}").write_bytes(info["image"])
(out/"source_pages.json").write_text(json.dumps(pages,ensure_ascii=False),encoding="utf-8")
print(f"Pages: {len(pages)}; unique embedded images: {len(seen)}; output: {out}")
