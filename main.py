"""CLI Giai đoạn 1, DEMO có nhãn rõ ràng; không giao diện hoặc 3D."""

import argparse
import json
import sys
from pathlib import Path

from lunar_model.config import Criterion, Constraints, DEMO_CONSTRAINTS, DEMO_CRITERIA
from lunar_model.pipeline import run_demo


def main() -> None:
    """Chạy demo, cho phép ghi đè thời gian, trọng số/mốc và ngưỡng qua JSON."""
    # Windows có thể dùng cp1252 cho pipe; luôn xuất được tài liệu/lỗi tiếng Việt.
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    root = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description="NASA Lunar Model — DEMO tổng hợp, Giai đoạn 1")
    parser.add_argument("--input", type=Path, default=root / "data/demo")
    parser.add_argument("--output", type=Path, default=root / "data/processed/demo")
    parser.add_argument("--landing", action="append", help="ISO UTC; có thể lặp để so sánh nhiều ngày giờ")
    parser.add_argument("--mission-hours", type=float, default=4)
    parser.add_argument("--step-hours", type=float, default=1)
    parser.add_argument("--config", type=Path, help="JSON chứa criteria và constraints")
    args = parser.parse_args()
    try:
        criteria, constraints = DEMO_CRITERIA, DEMO_CONSTRAINTS
        if args.config:
            config = json.loads(args.config.read_text(encoding="utf-8"))
            criteria = tuple(Criterion(**c) for c in config["criteria"])
            constraints = Constraints(**config["constraints"])
        report = run_demo(args.input, args.output,
                          args.landing or ["2026-01-01T00:00:00Z"],
                          args.mission_hours, args.step_hours, criteria, constraints)
    except (ValueError, OSError, KeyError, TypeError, OverflowError) as exc:
        parser.exit(2, f"Lỗi đầu vào: {exc}\n")
    print("DEMO — Dữ liệu tổng hợp, không phải kết quả NASA đã kiểm chứng.")
    print(f"Ứng viên: {report['candidate_count']}; khả thi: {report['feasible_count']}")
    print(f"{report['status']}; tốt nhất: {report['best_site_id']}")
    print(f"Đầu ra: {args.output.resolve()}")


if __name__ == "__main__":
    main()

