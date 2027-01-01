import { describe, expect, it } from "vitest";
import { checkVisitCare, estimateCopay, parseVisits } from "@/lib/calculator";

describe("checkVisitCare", () => {
  it.each([
    // 인지지원등급은 시간·횟수를 고르기 전부터 막는다
    ["cognitive_support", null, NaN, { status: "blocked", reason: "cognitive-support" }],
    ["cognitive_support", 60, 10, { status: "blocked", reason: "cognitive-support" }],

    // 3·4등급 210분 이상은 월 4회까지만 계산한다
    ["3", 210, NaN, { status: "conditional", reason: "long-visit-request" }],
    ["3", 240, 4, { status: "conditional", reason: "long-visit-request" }],
    ["4", 210, 4, { status: "conditional", reason: "long-visit-request" }],
    ["3", 240, 5, { status: "blocked", reason: "long-visit-over-limit" }],
    ["3", 240, 31, { status: "blocked", reason: "long-visit-over-limit" }],
    ["4", 210, 5, { status: "blocked", reason: "long-visit-over-limit" }],
    ["3", 180, 31, { status: "ok" }],
    ["4", 180, 31, { status: "ok" }],

    // 1·2등급은 240분도 매일 계산한다
    ["1", 240, 31, { status: "ok" }],
    ["2", 210, 31, { status: "ok" }],

    // 5등급은 인지활동형(120~180분)만 계산한다
    ["5", null, NaN, { status: "ok" }],
    ["5", 120, 20, { status: "conditional", reason: "grade5-cognitive-activity" }],
    ["5", 180, 20, { status: "conditional", reason: "grade5-cognitive-activity" }],
    ["5", 90, 20, { status: "blocked", reason: "grade5-general" }],
    ["5", 210, 4, { status: "blocked", reason: "grade5-general" }],

    // 하루 1회만 되는 이용은 가장 긴 달(31일)에도 31회를 넘을 수 없다
    ["5", 150, 31, { status: "conditional", reason: "grade5-cognitive-activity" }],
    ["5", 150, 32, { status: "blocked", reason: "once-a-day-over-limit" }],
    ["5", 90, 32, { status: "blocked", reason: "grade5-general" }],
    ["1", 240, 32, { status: "blocked", reason: "once-a-day-over-limit" }],
    ["2", 210, 32, { status: "blocked", reason: "once-a-day-over-limit" }],

    // 180분 이하는 하루 3회까지 되므로 32회부터 조건을 알리고 94회부터 막는다
    ["3", 60, 32, { status: "conditional", reason: "multiple-visits-a-day" }],
    ["1", 180, 93, { status: "conditional", reason: "multiple-visits-a-day" }],
    ["3", 60, 94, { status: "blocked", reason: "three-a-day-over-limit" }],
    ["2", 30, 94, { status: "blocked", reason: "three-a-day-over-limit" }],
  ])("%s등급 %s분 %s회", (grade, duration, visits, want) => {
    expect(checkVisitCare(grade, duration, visits)).toEqual(want);
  });
});

describe("parseVisits", () => {
  it.each([
    ["1", 1],
    ["20", 20],
    [" 20 ", 20],
  ])("%j은 %d회로 읽는다", (input, want) => {
    expect(parseVisits(input)).toBe(want);
  });

  // parseInt처럼 앞자리만 읽으면 4.9회가 4회가 되어 월 4회 제한까지 통과한다
  it.each(["", "0", "-3", "4.9", "0.9", "1e2", "20회"])("%j은 횟수로 읽지 않는다", (input) => {
    expect(parseVisits(input)).toBeNaN();
  });
});

describe("estimateCopay", () => {
  it("한도 안은 15%만, 한도 초과분은 전액을 본인부담에 더한다", () => {
    // 70,080원 × 31회 = 2,172,480원, 3등급 한도 1,528,200원
    expect(estimateCopay(70080, 31, 1528200)).toEqual({
      totalCost: 2172480,
      covered: 1528200,
      excess: 644280,
      oop15: 229230,
      totalOop: 873510,
    });
  });

  it("한도 안이면 초과분이 없다", () => {
    expect(estimateCopay(43430, 20, 1208900)).toEqual({
      totalCost: 868600,
      covered: 868600,
      excess: 0,
      oop15: 130290,
      totalOop: 130290,
    });
  });
});
