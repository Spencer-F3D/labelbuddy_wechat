import type { AppLanguage } from './types';
import { pick as libPick, type Bi } from '../lib/src/data/fitnessContent';

const PT_FITNESS_MAP: Record<string, string> = {
  'Build muscle': 'Ganhar músculo',
  'Add weight gradually with fewer reps — and eat enough protein.':
    'Aumente a carga gradualmente com menos repetições — e garanta proteína suficiente.',
  'Eat slightly above maintenance (+10%) or the training will not turn into muscle.':
    'Coma ligeiramente acima da manutenção (+10%), senão o treino não se traduz em músculo.',

  'Lose fat': 'Perder gordura',
  'Same weights with shorter rests plus cardio. Eat a little less, but do not starve.':
    'Mantenha os pesos com descansos mais curtos e cardio. Coma um pouco menos, sem passar fome.',
  'Protein goes UP while cutting (2 g/kg) — otherwise you lose muscle, not fat.':
    'Na perda de gordura a proteína sobe (2 g/kg) — caso contrário perde músculo em vez de gordura.',

  'Tone & shape': 'Tonificar',
  'Moderate weight and reps — control matters more than adding weight.':
    'Carga e repetições moderadas — controlar o movimento importa mais do que aumentar o peso.',
  'Stay at maintenance with enough protein and your shape will change gradually.':
    'Mantenha as calorias de manutenção com proteína suficiente e a forma física evoluirá gradualmente.',

  Chest: 'Peito',
  Back: 'Costas',
  Legs: 'Pernas',
  Shoulders: 'Ombros',
  Arms: 'Braços',
  Core: 'Core',
  Cardio: 'Cardio',

  'Bench press': 'Supino',
  'Push-up': 'Flexões',
  'Dumbbell fly': 'Aberturas com halteres',
  'Lat pulldown': 'Puxada na polia alta',
  'Pull-up': 'Elevações na barra',
  Row: 'Remada',
  Deadlift: 'Peso morto',
  Squat: 'Agachamento',
  Lunge: 'Afundos (Lunge)',
  'Leg press': 'Prensa de pernas',
  'Calf raise': 'Elevação de gémeos',
  'Shoulder press': 'Desenvolvimento de ombros',
  'Lateral raise': 'Elevação lateral',
  'Biceps curl': 'Curl de bíceps',
  'Triceps pushdown': 'Extensão de tríceps na polia',
  Plank: 'Prancha',
  Crunch: 'Abdominais (Crunch)',
  'Brisk walk': 'Caminhada rápida',
  Run: 'Corrida',
  'Skipping rope': 'Saltar à corda',

  'Barbell / dumbbell': 'Barra / halteres',
  None: 'Sem equipamento',
  Dumbbell: 'Halteres',
  'Cable machine': 'Máquina de cabos',
  'Pull-up bar': 'Barra fixa',
  Barbell: 'Barra',
  'Barbell / bodyweight': 'Barra / peso corporal',
  'Dumbbell / bodyweight': 'Halteres / peso corporal',
  'Leg press machine': 'Máquina de prensa',
  Rope: 'Corda',

  'Legs, chest, back, core': 'Pernas, peito, costas, core',
  'Back, shoulders, legs, core': 'Costas, ombros, pernas, core',
  'Chest, shoulders, arms': 'Peito, ombros, braços',
  'Back, arms, core': 'Costas, braços, core',
  'Legs, core': 'Pernas, core',
  'Chest, back, shoulders, arms': 'Peito, costas, ombros, braços',
  'Back, legs, core': 'Costas, pernas, core',
  'Chest, arms': 'Peito, braços',
  'Shoulders, arms': 'Ombros, braços',
  'Back, legs, chest, core': 'Costas, pernas, peito, core',
  'Chest, shoulders': 'Peito, ombros',

  'After each session, add 20–30 minutes of brisk walking or cycling (slightly out of breath but able to talk).':
    'Após cada treino, faça 20–30 minutos de caminhada rápida ou bicicleta (ligeiramente ofegante, mas conseguindo falar).',
  'Twice a week, 20 minutes of cardio is enough — you do not need to exhaust yourself.':
    'Duas vezes por semana, 20 minutos de cardio são suficientes — não precisa de chegar à exaustão.',
};

export function pickFitnessText(bi: Bi, language: AppLanguage): string {
  if (language === 'pt') {
    return PT_FITNESS_MAP[bi.en] ?? bi.en;
  }
  return libPick(bi, language);
}
