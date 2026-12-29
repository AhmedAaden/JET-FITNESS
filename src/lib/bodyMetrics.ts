import type {
  ActivityLevel,
  BiologicalSex,
  BodyMetricsResult,
} from '../shared/types.ts';

export interface BodyMetricsInput {
  sex: BiologicalSex;
  ageYears: number;
  heightCm: number;
  weightKg: number;
  neckCm: number;
  waistCm: number;
  hipCm: number;
  manualBodyFatPct?: number | null;
  activityLevel: ActivityLevel;
  goal: string;
}

const ACTIVITY_MULTIPLIERS = new Map<ActivityLevel, number>([
  ['sedentary', 1.2],
  ['light', 1.375],
  ['moderate', 1.55],
  ['active', 1.725],
  ['athlete', 1.9],
]);

export function cmToFtIn(cm: number): { ft: number; inches: number } {
  const totalIn = cm / 2.54;
  const ft = Math.floor(totalIn / 12);
  const inches = Math.round((totalIn - ft * 12) * 10) / 10;
  return { ft, inches };
}

export function ftInToCm(ft: number, inches: number): number {
  return Math.max(0, (ft * 12 + inches) * 2.54);
}

export function kgToLbs(kg: number): number {
  return kg * 2.20462262;
}

export function lbsToKg(lbs: number): number {
  return lbs / 2.20462262;
}

export function cmToIn(cm: number): number {
  return cm / 2.54;
}

export function inToCm(inches: number): number {
  return inches * 2.54;
}

export function getBmiCategory(
  bmi: number,
): 'Underweight' | 'Healthy' | 'Overweight' | 'Obese' {
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Healthy';
  if (bmi < 30) return 'Overweight';
  return 'Obese';
}

export function getBodyFatCategory(sex: BiologicalSex, pct: number): string {
  if (sex === 'male') {
    if (pct < 6) return 'Essential Fat';
    if (pct < 14) return 'Athletic';
    if (pct < 18) return 'Fitness';
    if (pct < 25) return 'Average';
    return 'Above Average';
  }
  if (pct < 14) return 'Essential Fat';
  if (pct < 21) return 'Athletic';
  if (pct < 25) return 'Fitness';
  if (pct < 32) return 'Average';
  return 'Above Average';
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Computes BMI (WHO), Body Fat % (U.S. Navy circumference formula or manual override),
 * Lean/Fat Mass, BMR (Mifflin-St Jeor), TDEE, and goal-based calorie & protein targets.
 */
export function calculateBodyMetrics(input: BodyMetricsInput): BodyMetricsResult {
  const heightCm = Math.max(100, Math.min(250, input.heightCm || 175));
  const weightKg = Math.max(25, Math.min(350, input.weightKg || 75));
  const ageYears = Math.max(14, Math.min(100, input.ageYears || 28));
  const heightM = heightCm / 100;

  const bmi = round1(weightKg / (heightM * heightM));
  const bmiCategory = getBmiCategory(bmi);
  const healthyWeightMinKg = round1(18.5 * heightM * heightM);
  const healthyWeightMaxKg = round1(24.9 * heightM * heightM);

  // Body fat % calculation (manual override takes priority over U.S. Navy estimate)
  let bodyFatPct: number | null = null;
  let bodyFatMethod: 'navy' | 'manual' | 'incomplete' = 'incomplete';

  if (
    typeof input.manualBodyFatPct === 'number' &&
    Number.isFinite(input.manualBodyFatPct) &&
    input.manualBodyFatPct >= 3 &&
    input.manualBodyFatPct <= 60
  ) {
    bodyFatPct = round1(input.manualBodyFatPct);
    bodyFatMethod = 'manual';
  } else if (input.sex === 'male') {
    const diff = input.waistCm - input.neckCm;
    if (input.neckCm >= 20 && input.waistCm >= 40 && diff > 1) {
      const bf =
        495 /
          (1.0324 -
            0.19077 * Math.log10(diff) +
            0.15456 * Math.log10(heightCm)) -
        450;
      if (Number.isFinite(bf)) {
        bodyFatPct = round1(Math.max(3, Math.min(60, bf)));
        bodyFatMethod = 'navy';
      }
    }
  } else {
    const sumMinusNeck = input.waistCm + input.hipCm - input.neckCm;
    if (
      input.neckCm >= 20 &&
      input.waistCm >= 40 &&
      input.hipCm >= 50 &&
      sumMinusNeck > 5
    ) {
      const bf =
        495 /
          (1.29579 -
            0.35004 * Math.log10(sumMinusNeck) +
            0.221 * Math.log10(heightCm)) -
        450;
      if (Number.isFinite(bf)) {
        bodyFatPct = round1(Math.max(8, Math.min(60, bf)));
        bodyFatMethod = 'navy';
      }
    }
  }

  const bodyFatCategory =
    bodyFatPct !== null ? getBodyFatCategory(input.sex, bodyFatPct) : 'Add measurements';

  const fatMassKg =
    bodyFatPct !== null ? round1(weightKg * (bodyFatPct / 100)) : null;
  const leanMassKg =
    fatMassKg !== null ? round1(Math.max(0, weightKg - fatMassKg)) : null;

  // Mifflin-St Jeor BMR
  const sexOffset = input.sex === 'male' ? 5 : -161;
  const bmrKcal = Math.round(
    10 * weightKg + 6.25 * heightCm - 5 * ageYears + sexOffset,
  );
  const multiplier = ACTIVITY_MULTIPLIERS.get(input.activityLevel) ?? 1.55;
  const tdeeKcal = Math.round(bmrKcal * multiplier);

  // Goal-adjusted daily energy target
  let targetCaloriesKcal = tdeeKcal;
  if (input.goal === 'Fat Loss') {
    targetCaloriesKcal = Math.max(input.sex === 'male' ? 1500 : 1200, Math.round(tdeeKcal * 0.82));
  } else if (input.goal === 'Hypertrophy') {
    targetCaloriesKcal = Math.round(tdeeKcal * 1.1);
  } else if (input.goal === 'Strength') {
    targetCaloriesKcal = Math.round(tdeeKcal * 1.05);
  }

  // Protein target anchored to lean body mass when available, else bodyweight
  const proteinBaseKg = leanMassKg !== null ? leanMassKg : weightKg * 0.82;
  const proteinFactor =
    input.goal === 'Fat Loss' || input.goal === 'Hypertrophy' ? 2.1 : 1.9;
  const proteinGrams = Math.round(Math.max(65, Math.min(320, proteinBaseKg * proteinFactor)));

  return {
    bmi,
    bmiCategory,
    healthyWeightMinKg,
    healthyWeightMaxKg,
    bodyFatPct,
    bodyFatMethod,
    bodyFatCategory,
    leanMassKg,
    fatMassKg,
    bmrKcal,
    tdeeKcal,
    targetCaloriesKcal,
    proteinGrams,
  };
}
