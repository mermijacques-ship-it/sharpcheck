export interface GoNoGoTrialSpec {
  id: number;
  isGo: boolean;
  isiMs: number;
}

export interface NBackStepSpec {
  index: number;
  cell: number;
  isTarget: boolean;
}

export type StroopColorId = 'rouge' | 'bleu' | 'vert' | 'jaune';

export interface StroopColorDef {
  id: StroopColorId;
  label: string;
  hex: string;
  keyHint: string;
}

export interface StroopTrialSpec {
  word: StroopColorDef;
  ink: StroopColorDef;
  isCongruent: boolean;
}

export interface MathProblemSpec {
  prompt: string;
  answer: number;
  choices: number[];
}

export const STROOP_COLORS: StroopColorDef[] = [
  { id: 'rouge', label: 'ROUGE', hex: '#F43F5E', keyHint: '1' },
  { id: 'bleu', label: 'BLEU', hex: '#38BDF8', keyHint: '2' },
  { id: 'vert', label: 'VERT', hex: '#10B981', keyHint: '3' },
  { id: 'jaune', label: 'JAUNE', hex: '#FACC15', keyHint: '4' },
];

export function randomInt(min: number, max: number, rng: () => number = Math.random): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function shuffleArray<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Génère une séquence équilibrée Go (80 %) / No-Go (20 %),
 * avec le 1er essai toujours Go et jamais plus de 2 No-Go consécutifs.
 */
export function generateGoNoGoTrials(
  count: number,
  rng: () => number = Math.random,
): GoNoGoTrialSpec[] {
  if (count <= 0) return [];
  const noGoCount = Math.max(1, Math.round(count * 0.2));
  const remaining = Math.max(0, count - 1);
  const pool: boolean[] = Array.from({ length: remaining }, (_, idx) => idx >= noGoCount);

  let ordered: boolean[] = [true, ...shuffleArray(pool, rng)];
  // Évite les séries de plus de 2 No-Go consécutifs pour rester homogène
  for (let attempt = 0; attempt < 12; attempt++) {
    let valid = true;
    let streak = 0;
    for (const isGo of ordered) {
      streak = isGo ? 0 : streak + 1;
      if (streak > 2) {
        valid = false;
        break;
      }
    }
    if (valid) break;
    ordered = [true, ...shuffleArray(pool, rng)];
  }

  // Garantie de sécurité si aléa résiduel
  let consecNoGo = 0;
  for (let i = 1; i < ordered.length; i++) {
    if (!ordered[i]) {
      consecNoGo++;
      if (consecNoGo > 2) {
        const swapIdx = ordered.findIndex(
          (val, idx) => idx > 0 && val && (idx === 0 || ordered[idx - 1]),
        );
        if (swapIdx !== -1) {
          ordered[i] = true;
          ordered[swapIdx] = false;
          consecNoGo = 0;
        }
      }
    } else {
      consecNoGo = 0;
    }
  }

  return ordered.map((isGo, idx) => ({
    id: idx,
    isGo,
    isiMs: randomInt(900, 1350, rng),
  }));
}

/**
 * Génère une séquence Spatial 2-Back sur une grille 3x3 (cases 0..8).
 * Les 2 premiers pas sont des pas d'amorçage (isTarget = false).
 * Environ 30 % des pas notés sont des cibles exactes (pos[i] === pos[i-2]),
 * avec insertion occasionnelle de leurres i-1 ou i-3.
 */
export function generateNBackSequence(
  totalSteps: number,
  rng: () => number = Math.random,
): NBackStepSpec[] {
  if (totalSteps <= 0) return [];
  const steps: NBackStepSpec[] = [];
  const scoredCount = Math.max(0, totalSteps - 2);
  const targetGoal = Math.max(1, Math.round(scoredCount * 0.3));

  const targetFlags = shuffleArray(
    Array.from({ length: scoredCount }, (_, idx) => idx < targetGoal),
    rng,
  );

  for (let i = 0; i < totalSteps; i++) {
    if (i < 2) {
      let cell = randomInt(0, 8, rng);
      if (i === 1 && rng() < 0.7 && cell === steps[0].cell) {
        cell = (cell + randomInt(1, 8, rng)) % 9;
      }
      steps.push({ index: i, cell, isTarget: false });
      continue;
    }

    const shouldBeTarget = targetFlags[i - 2];
    const twoBackCell = steps[i - 2].cell;
    if (shouldBeTarget) {
      steps.push({ index: i, cell: twoBackCell, isTarget: true });
    } else {
      let cell: number;
      const roll = rng();
      if (roll < 0.2 && steps[i - 1].cell !== twoBackCell) {
        // Leurre 1-back
        cell = steps[i - 1].cell;
      } else if (i >= 3 && roll < 0.35 && steps[i - 3].cell !== twoBackCell) {
        // Leurre 3-back
        cell = steps[i - 3].cell;
      } else {
        const candidates = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((c) => c !== twoBackCell);
        cell = candidates[randomInt(0, candidates.length - 1, rng)];
      }
      steps.push({ index: i, cell, isTarget: false });
    }
  }

  return steps;
}

/**
 * Génère un stimulus Stroop (70 % incongruents, 30 % congruents).
 */
export function generateStroopTrial(
  rng: () => number = Math.random,
  previousInkId?: StroopColorId,
): StroopTrialSpec {
  const isCongruent = rng() < 0.3;
  const inkCandidates = previousInkId
    ? STROOP_COLORS.filter((c) => c.id !== previousInkId)
    : STROOP_COLORS;
  const ink = inkCandidates[randomInt(0, inkCandidates.length - 1, rng)];

  if (isCongruent) {
    return { word: ink, ink, isCongruent: true };
  }

  const wordCandidates = STROOP_COLORS.filter((c) => c.id !== ink.id);
  const word = wordCandidates[randomInt(0, wordCandidates.length - 1, rng)];
  return { word, ink, isCongruent: false };
}

/**
 * Génère un problème de calcul rapide (addition, soustraction positive ou multiplication)
 * avec 4 choix distincts incluant 3 distracteurs plausibles.
 */
export function generateMathProblem(rng: () => number = Math.random): MathProblemSpec {
  const kindRoll = rng();
  let prompt = '';
  let answer = 0;

  if (kindRoll < 0.42) {
    // Addition à 2 chiffres sans retenue triviale
    const a = randomInt(14, 79, rng);
    const b = randomInt(13, 68, rng);
    answer = a + b;
    prompt = `${a} + ${b}`;
  } else if (kindRoll < 0.78) {
    // Soustraction positive à 2 chiffres
    const b = randomInt(13, 58, rng);
    const diff = randomInt(12, 64, rng);
    const a = b + diff;
    answer = diff;
    prompt = `${a} − ${b}`;
  } else {
    // Multiplication mentale courante
    const a = randomInt(6, 16, rng);
    const b = randomInt(3, 9, rng);
    answer = a * b;
    prompt = `${a} × ${b}`;
  }

  const offsets = shuffleArray([-10, 10, -2, 2, -1, 1, -4, 4, -8, 8, -12, 12], rng);
  const distractors = new Set<number>();

  for (const offset of offsets) {
    if (distractors.size >= 3) break;
    const candidate = answer + offset;
    if (candidate > 0 && candidate !== answer) {
      distractors.add(candidate);
    }
  }

  let fallback = 3;
  while (distractors.size < 3) {
    const candidate = answer + fallback;
    if (candidate > 0 && candidate !== answer) {
      distractors.add(candidate);
    }
    fallback += 2;
  }

  const choices = shuffleArray([answer, ...Array.from(distractors).slice(0, 3)], rng);
  return { prompt, answer, choices };
}
