// Dominio puro: calculo de BMR/TDEE y reparto de macros (Mifflin-St Jeor).
// Sin DOM ni red: testeable directamente desde Node (ver test/domain.test.js).

export function calcularMacros({ sex, age, weight, height, activityFactor, goal }) {
  const bmr =
    sex === 'male'
      ? 10 * weight + 6.25 * height - 5 * age + 5
      : 10 * weight + 6.25 * height - 5 * age - 161;
  const tdee = bmr * activityFactor;
  const calories =
    goal === 'loss'
      ? Math.round(tdee * 0.85)
      : goal === 'gain'
        ? Math.round(tdee * 1.15)
        : Math.round(tdee);

  const proteinG = Math.round(weight * 2.0);
  const proteinCal = proteinG * 4;
  const fatCal = Math.round(calories * 0.25);
  const fatG = Math.round(fatCal / 9);
  const remainingCal = calories - proteinCal - fatCal;
  const carbsG = Math.max(0, Math.round(remainingCal / 4));

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    calories,
    proteinG,
    proteinCal,
    fatG,
    fatCal,
    carbsG,
  };
}
