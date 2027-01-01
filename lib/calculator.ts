// 등급별 제한의 근거는 보건복지부고시 「장기요양급여 제공기준 및 급여비용 산정방법 등에 관한
// 고시」(제2026-310호, 2027-01-01 시행)다. 고시가 개정되면 아래 조항부터 다시 대조한다.

// 수가(제18조)와 월 한도액(제13조 제1항)은 DB에 있고 관리자 화면에서 저장한다. 금액을 새 고시로
// 바꿀 때 이 연도와 계산기 안내의 가산율(제20조 제1항)도 함께 맞춘다.
export const RATE_YEAR = 2027;

export type VisitCareCheck =
  | { status: "ok" }
  | {
      status: "conditional";
      reason: "long-visit-request" | "grade5-cognitive-activity" | "multiple-visits-a-day";
    }
  | {
      status: "blocked";
      reason:
        | "cognitive-support"
        | "grade5-general"
        | "long-visit-over-limit"
        | "once-a-day-over-limit"
        | "three-a-day-over-limit";
    };

// 어느 달인지 묻지 않으므로 하루 단위 제한은 가장 긴 달로 환산한다.
const MAX_DAYS = 31;
export const MAX_VISITS = MAX_DAYS * 3;

/** 1 이상의 정수만 횟수로 읽는다. 그 밖의 입력은 NaN이다. */
export function parseVisits(input: string): number {
  const text = input.trim();
  return /^\d+$/.test(text) && Number(text) > 0 ? Number(text) : NaN;
}

export function checkVisitCare(
  grade: string,
  durationMinutes: number | null,
  visits: number,
): VisitCareCheck {
  // 제2조 제3항: 방문요양은 가족휴가제 종일 방문요양으로만 이용할 수 있다.
  if (grade === "cognitive_support") return { status: "blocked", reason: "cognitive-support" };
  if (durationMinutes === null) return { status: "ok" };

  // 제17조 제5항·제7항: 일반 방문요양은 받을 수 없고 인지활동형(1회 120~180분)만 받는다.
  // 인지활동형은 1일 1회다.
  if (grade === "5") {
    if (durationMinutes < 120 || durationMinutes > 180)
      return { status: "blocked", reason: "grade5-general" };
    return visits > MAX_DAYS
      ? { status: "blocked", reason: "once-a-day-over-limit" }
      : { status: "conditional", reason: "grade5-cognitive-activity" };
  }

  // 제19조 제4항: 210분 이상 연속 이용은 특별한 요청이 있을 때 월 4일까지다.
  if ((grade === "3" || grade === "4") && durationMinutes >= 210) {
    return visits > 4
      ? { status: "blocked", reason: "long-visit-over-limit" }
      : { status: "conditional", reason: "long-visit-request" };
  }

  // 제19조 제2항: 1·2등급의 210분·240분 수가는 1일 1회만 산정한다.
  if (durationMinutes >= 210) {
    return visits > MAX_DAYS
      ? { status: "blocked", reason: "once-a-day-over-limit" }
      : { status: "ok" };
  }

  // 제19조 제1항: 180분까지는 필요한 경우 1일 3회까지 산정한다.
  if (visits > MAX_VISITS) return { status: "blocked", reason: "three-a-day-over-limit" };
  if (visits > MAX_DAYS) return { status: "conditional", reason: "multiple-visits-a-day" };
  return { status: "ok" };
}

export function estimateCopay(price: number, visits: number, monthlyLimit: number) {
  const totalCost = price * visits;
  const covered = Math.min(totalCost, monthlyLimit);
  const excess = Math.max(0, totalCost - monthlyLimit);
  const oop15 = Math.round(covered * 0.15);
  return { totalCost, covered, excess, oop15, totalOop: oop15 + excess };
}
