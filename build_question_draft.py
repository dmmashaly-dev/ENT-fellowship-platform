#!/usr/bin/env python3
"""
Create a REVIEW-ONLY CSV draft from page text.
Question extraction from a heavily annotated multi-paper MCQ book is ambiguous;
this tool intentionally does not infer correct answers. Review every row manually.
"""
import argparse,csv,json,re
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument("source_json");p.add_argument("--out",default="question_draft.csv");a=p.parse_args()
pages=json.loads(Path(a.source_json).read_text(encoding="utf-8"))
rows=[]
for page in pages:
    text=page["text"]
    matches=list(re.finditer(r"(?m)^\s*(\d{1,3})\s*[.)]\s+(.+?)(?=^\s*[A-Ea-e]\s*[.)]\s+|\Z)",text,re.S))
    for m in matches:
        q=m.group(2).strip()
        if len(q)>20:
            rows.append({"source_page":page["page"],"question_number":m.group(1),"question_text":" ".join(q.split()),"options_json":"[]","correct_option":"","answer_status":"unverified"})
with open(a.out,"w",newline="",encoding="utf-8-sig") as f:
    w=csv.DictWriter(f,fieldnames=["source_page","question_number","question_text","options_json","correct_option","answer_status"]);w.writeheader();w.writerows(rows)
print(f"Draft candidates: {len(rows)}. Correct answers/options are intentionally blank; review before import.")
