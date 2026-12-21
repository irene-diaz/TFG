// Dominio puro: plan de entrenamiento semanal segun objetivo y perfil.
// (Logica y textos conservados de la version original; extraer los
// ejercicios a datos puros queda como mejora futura.)

const REST_DAY =
  'Descanso / Movilidad: Estiramientos dinámicos (10 min), yoga ligero o caminata suave (20-30 min).';

export function generarPlanEntrenamiento(formData) {
  const { goal, activityFactor, age, weight, sex } = formData;
  const semana = {};

  const esSedentario = activityFactor <= 1.375;
  const esActivo = activityFactor >= 1.725;
  const esJoven = age < 30;
  const esPesado = weight > 80;
  const esMujer = sex === 'female';
  const impactoBajo = !esJoven || esPesado;

  const ajustarIntensidad = (ejercicio) => {
    if (impactoBajo) return ejercicio.replace('pesos libres', 'máquina o banda elástica');
    if (esActivo) return ejercicio + ' (aumenta peso si es fácil)';
    return ejercicio;
  };

  for (let dia = 1; dia <= 7; dia++) {
    let entrenamiento = '';

    if (dia === 4 || dia === 7) {
      entrenamiento = REST_DAY;
    } else {
      let ejercicios = [];
      let foco = '';

      switch (goal) {
        case 'loss': {
          foco = 'Pérdida de peso: Cardio + fuerza ligera';
          if (dia === 1) {
            ejercicios = [
              ajustarIntensidad(
                'Sentadillas: 3 series de 12 repeticiones (sin peso o con mancuernas ligeras)',
              ),
              'Burpees: 3 series de 10 repeticiones',
              'Plancha: 3 series de 30 segundos',
              'Caminadora o bici: 20-30 min a ritmo moderado',
            ];
          } else if (dia === 2) {
            ejercicios = [
              'Saltos de cuerda: 3 series de 2 min',
              ajustarIntensidad('Flexiones de brazos: 3 series de 10 repeticiones'),
              'Mountain climbers: 3 series de 20 repeticiones por pierna',
              'Cardio HIIT: 20 min (alternar 30 seg sprint / 30 seg descanso)',
            ];
          } else if (dia === 3) {
            ejercicios = [
              ajustarIntensidad('Peso muerto rumano: 3 series de 10 repeticiones'),
              'Remo con banda elástica: 3 series de 12 repeticiones',
              'Abdominales: 3 series de 15 repeticiones',
              'Caminata rápida: 30 min',
            ];
          } else if (dia === 5) {
            ejercicios = [
              'Circuito: Saltos, flexiones, sentadillas (3 rondas de 10 cada uno)',
              'Plancha lateral: 3 series de 20 seg por lado',
              'Bicicleta estática: 25 min',
            ];
          } else if (dia === 6) {
            ejercicios = [
              ajustarIntensidad('Press de hombros: 3 series de 12 repeticiones'),
              'Elevaciones laterales: 3 series de 12 repeticiones',
              'Cardio mixto: 30 min (correr/caminar)',
            ];
          }
          break;
        }
        case 'gain': {
          foco = 'Ganancia muscular: Fuerza + hipertrofia';
          if (dia === 1) {
            ejercicios = [
              ajustarIntensidad(
                'Sentadillas: 4 series de 8-10 repeticiones (con barra o mancuernas)',
              ),
              ajustarIntensidad('Press de banca: 4 series de 8 repeticiones'),
              'Remo con barra: 3 series de 10 repeticiones',
              'Fondos en paralelas: 3 series de 10 repeticiones',
            ];
          } else if (dia === 2) {
            ejercicios = [
              ajustarIntensidad('Peso muerto: 4 series de 6-8 repeticiones'),
              'Elevaciones de talones: 3 series de 12 repeticiones',
              'Curl de bíceps: 3 series de 10 repeticiones',
              'Extensiones de tríceps: 3 series de 10 repeticiones',
            ];
          } else if (dia === 3) {
            ejercicios = [
              ajustarIntensidad('Press militar: 4 series de 8 repeticiones'),
              'Dominadas asistidas: 3 series de 8 repeticiones',
              'Abdominales con peso: 3 series de 12 repeticiones',
              'Puente de glúteos: 3 series de 15 repeticiones',
            ];
          } else if (dia === 5) {
            ejercicios = [
              ajustarIntensidad('Sentadillas frontales: 4 series de 8 repeticiones'),
              'Press inclinado: 3 series de 10 repeticiones',
              'Tirón a una mano: 3 series de 10 repeticiones por lado',
            ];
          } else if (dia === 6) {
            ejercicios = [
              'Circuito de fuerza: Sentadillas, press, remo (3 rondas de 8-10 cada uno)',
              'Cardio ligero: 15 min para recuperación',
            ];
          }
          break;
        }
        case 'maintain':
        default: {
          foco = 'Mantenimiento: Mix de fuerza y cardio';
          if (dia === 1) {
            ejercicios = [
              ajustarIntensidad('Sentadillas: 3 series de 10 repeticiones'),
              ajustarIntensidad('Press de banca: 3 series de 10 repeticiones'),
              'Plancha: 3 series de 45 segundos',
              'Caminata: 20 min',
            ];
          } else if (dia === 2) {
            ejercicios = [
              'Burpees modificados: 3 series de 8 repeticiones',
              ajustarIntensidad('Remo: 3 series de 12 repeticiones'),
              'Abdominales: 3 series de 20 repeticiones',
              'Bicicleta: 25 min',
            ];
          } else if (dia === 3) {
            ejercicios = [
              ajustarIntensidad('Peso muerto: 3 series de 10 repeticiones'),
              'Flexiones: 3 series de 12 repeticiones',
              'Elevaciones laterales: 3 series de 12 repeticiones',
            ];
          } else if (dia === 5) {
            ejercicios = [
              ajustarIntensidad('Press de hombros: 3 series de 10 repeticiones'),
              'Dominadas: 3 series de 6-8 repeticiones',
              'Circuito cardio: 20 min',
            ];
          } else if (dia === 6) {
            ejercicios = [
              'Circuito mixto: Saltos, flexiones, sentadillas (3 rondas)',
              'Estiramientos: 10 min',
            ];
          }
          break;
        }
      }

      if (esMujer && goal === 'gain') {
        ejercicios.push('Puente de glúteos: 3 series de 15 repeticiones');
      }
      if (esSedentario) {
        ejercicios.push('Añade 10-15 min de cardio extra al final');
      }

      entrenamiento = `${foco}\n- ${ejercicios.join('\n- ')}\nNota: Calienta 5 min antes. Descansa 60-90 seg entre series. Consulta a un entrenador si eres principiante.`;
    }

    semana[`Día ${dia}`] = entrenamiento;
  }

  return semana;
}
