import type { AppLanguage } from './types';
import { toLibLanguage } from './types';
import type { DietRecord, KnowledgeTopic, RiskLevel } from '../lib/src/types';
import {
  basisNoteName as libBasisNoteName,
  conditionName as libConditionName,
  nutrientName as libNutrientName,
  RISK_LABEL_EN,
} from '../lib/src/data/bilingual';
import {
  categoryName as libCategoryName,
  localizeDietRecord as libLocalizeDietRecord,
  profileDisplayName as libProfileDisplayName,
  topicLabel as libTopicLabel,
} from '../lib/src/data/bilingualContent';
import { describePercent as libDescribePercent } from '../lib/src/theme';

const PROFILE_UI_PT: Record<string, string> = {
  senior: 'Sénior',
  child: 'Criança',
  teen: 'Adolescente',
  fitness: 'Fitness',
  young: 'Jovem adulto',
  middle: 'Meia-idade',
  student: 'Estudante',
  pregnant: 'Gravidez',
};

const CATEGORY_NAME_PT: Record<string, string> = {
  all: 'Todos',
  cardio: 'Cardiovascular',
  metabolic: 'Metabólico',
  organ: 'Órgãos e ossos',
  digestive: 'Digestivo',
  allergen: 'Alergénios',
  other: 'Outro',
};

export const CONDITION_NAME_PT: Record<string, string> = {
  hypertension: 'Hipertensão',
  diabetes: 'Diabetes',
  hyperlipidemia: 'Colesterol elevado',
  gout: 'Gota',
  kidney_disease: 'Doença renal',
  cardiovascular: 'Doença cardiovascular',
  gerd: 'Refluxo gastroesofágico',
  osteoporosis: 'Osteoporose',
  peanut_allergy: 'Alergia a amendoim',
  seafood_allergy: 'Alergia a marisco',
  lactose_intolerance: 'Intolerância à lactose',
  gluten_sensitivity: 'Sensibilidade ao glúten',
  fatty_liver: 'Fígado gordo',
  heart_failure: 'Insuficiência cardíaca',
  iron_anemia: 'Anemia ferropénica',
  constipation: 'Obstipação',
  insomnia: 'Insónia',
  migraine: 'Enxaqueca',
  other: 'Outro',
};

const NUTRIENT_NAME_PT: Record<string, string> = {
  鈉: 'Sódio',
  鹽分: 'Sódio',
  Sodium: 'Sódio',
  鈣: 'Cálcio',
  Calcium: 'Cálcio',
  蛋白質: 'Proteína',
  Protein: 'Proteína',
  飽和脂肪: 'Gordura saturada',
  動物油: 'Gordura saturada',
  'Saturated fat': 'Gordura saturada',
  添加糖: 'Açúcar adicionado',
  糖: 'Açúcar',
  'Added sugar': 'Açúcar adicionado',
  膳食纖維: 'Fibra alimentar',
  纖維: 'Fibra alimentar',
  'Dietary fiber': 'Fibra alimentar',
  咖啡因: 'Cafeína',
  Caffeine: 'Cafeína',
  熱量: 'Calorias',
  Calories: 'Calorias',
  脂肪: 'Gordura',
  Fat: 'Gordura',
  碳水化合物: 'Hidratos de carbono',
  Carbohydrate: 'Hidratos de carbono',
};

const TOPIC_LABEL_PT: Record<KnowledgeTopic, string> = {
  basics: 'Noções básicas',
  reading: 'Ler os números',
  dangers: 'Três ingredientes de risco',
  sodium_sugar: 'Armadilhas de sódio e açúcar',
  profiles: 'Dicas para o seu perfil',
  shopping: 'Compras inteligentes',
};

const RISK_LABEL_PT: Record<RiskLevel, string> = {
  red: 'Evitar',
  yellow: 'Atenção',
  green: 'Adequado',
};

const DIET_RECORD_PT: Record<
  string,
  {
    dateString: string;
    foodName: string;
    warningTitle: string;
    plainSummary: string;
    alternativeAdvice: string;
  }
> = {
  'rec-1': {
    dateString: 'Hoje 10:15',
    foodName: 'Flocos de aveia integrais',
    warningTitle: '✅ Adequado: rico em fibra, sem sódio, protege os vasos sanguíneos',
    plainSummary:
      'Olá! Esta aveia quase não tem sódio nem açúcar adicionado e é muito rica em fibra. Faz bem à tensão arterial e à digestão, podendo ser consumida ao pequeno-almoço.',
    alternativeAdvice: 'Cozinhe com leite de soja preta morno sem açúcar para uma refeição mais nutritiva.',
  },
  'rec-2': {
    dateString: 'Ontem 15:40',
    foodName: 'Leite de soja preta com pouco açúcar',
    warningTitle: '✅ Adequado: proteína vegetal natural',
    plainSummary:
      'Esta bebida de soja preta tem apenas vestígios de açúcar natural e zero frutose refinada adicionada, com boa proteína vegetal.',
    alternativeAdvice: 'Se preferir, aqueça ligeiramente numa chávena para ser mais suave para o estômago.',
  },
  'rec-3': {
    dateString: 'Há 2 dias 11:20',
    foodName: 'Massa instantânea de carne',
    warningTitle: '⚠️ Não recomendado: 2350 mg de sódio por embalagem',
    plainSummary:
      'O teor de sódio desta embalagem ultrapassa o limite de um dia inteiro. O tempero também contém aroma de óleo de amendoim, o que representa risco para hipertensão e alergia.',
    alternativeAdvice: 'Prefira massa simples de trigo-sarraceno ou arroz cozida em caldo leve com legumes.',
  },
  'rec-4': {
    dateString: 'Há 3 dias 14:10',
    foodName: 'Bolachas de água e sal marinho',
    warningTitle: '🟡 Atenção à porção: duas unidades bastam',
    plainSummary:
      'São crocantes, mas têm sal marinho na superfície. Duas ou três bolachas com chá são aceitáveis, mas não coma o pacote inteiro.',
    alternativeAdvice: 'Acompanhe com um copo grande de água morna para ajudar a equilibrar o sal.',
  },
  'rec-5': {
    dateString: 'Há 4 dias 09:50',
    foodName: 'Leite gordo natural sem açúcar',
    warningTitle: '✅ Adequado: naturalmente rico em cálcio para ossos fortes',
    plainSummary:
      'Feito com 100% leite fresco sem conservantes nem açúcares adicionados. O cálcio ajuda a manter os ossos saudáveis.',
    alternativeAdvice: 'Um copo de leite morno após o pequeno-almoço é bem absorvido.',
  },
  'rec-6': {
    dateString: 'Há 6 dias 16:30',
    foodName: 'Tofu seco estufado tradicional',
    warningTitle: '🟡 Atenção à porção: o molho tem sódio e açúcar elevados',
    plainSummary:
      'O tofu tem boa proteína vegetal, mas o molho leva bastante molho de soja e açúcar. Uma ou duas peças como lanche chegam.',
    alternativeAdvice: 'Prefira tofu fresco simples cozido a vapor com cebolinho e um fio de óleo de sésamo.',
  },
};

export function profileDisplayName(
  profileId: string,
  fallback: string,
  language: AppLanguage,
): string {
  if (language === 'pt') return PROFILE_UI_PT[profileId] ?? fallback;
  return libProfileDisplayName(profileId, fallback, toLibLanguage(language));
}

export function categoryName(
  categoryId: string,
  fallback: string,
  language: AppLanguage,
): string {
  if (language === 'pt') return CATEGORY_NAME_PT[categoryId] ?? fallback;
  return libCategoryName(categoryId, fallback, toLibLanguage(language));
}

export function conditionName(
  conditionId: string,
  fallback: string,
  language: AppLanguage,
): string {
  if (language === 'pt') return CONDITION_NAME_PT[conditionId] ?? fallback;
  return libConditionName(conditionId, fallback, toLibLanguage(language));
}

export function nutrientName(name: string, language: AppLanguage): string {
  if (language === 'pt') {
    if (NUTRIENT_NAME_PT[name]) return NUTRIENT_NAME_PT[name];
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(NUTRIENT_NAME_PT)) {
      if (k.toLowerCase() === lower) return v;
    }
    return name;
  }
  return libNutrientName(name, toLibLanguage(language));
}

export function topicLabel(
  topic: KnowledgeTopic,
  fallback: string,
  language: AppLanguage,
): string {
  if (language === 'pt') return TOPIC_LABEL_PT[topic] ?? fallback;
  return libTopicLabel(topic, fallback, toLibLanguage(language));
}

export function basisNoteName(note: string, language: AppLanguage): string {
  if (!note) return '';
  if (language !== 'pt') {
    return libBasisNoteName(note, toLibLanguage(language));
  }
  const enNormalized = libBasisNoteName(note, 'en') || note;
  let out = enNormalized
    .replace(/\bper serving\b/gi, 'por porção')
    .replace(/\bper pack\b/gi, 'por embalagem')
    .replace(/\bper slice\b/gi, 'por fatia')
    .replace(/\bper piece\b/gi, 'por unidade')
    .replace(/\bper cup\b/gi, 'por chávena')
    .replace(/\bservings\b/gi, 'porções')
    .replace(/\bserving\b/gi, 'porção')
    .replace(/\bpacks\b/gi, 'embalagens')
    .replace(/\bpack\b/gi, 'embalagem')
    .replace(/\bslices\b/gi, 'fatias')
    .replace(/\bslice\b/gi, 'fatia')
    .replace(/\bpieces\b/gi, 'unidades')
    .replace(/\bpiece\b/gi, 'unidade')
    .replace(/\bcups\b/gi, 'chávenas')
    .replace(/\bcup\b/gi, 'chávena');

  if (/[\u4e00-\u9fff]/.test(out)) {
    return '';
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function describePercentLocalized(percent: number, language: AppLanguage): string {
  if (language !== 'pt') {
    return libDescribePercent(percent, toLibLanguage(language));
  }
  if (percent >= 100) return 'Excede o limite diário';
  if (percent >= 70) return 'Quase no limite diário';
  if (percent >= 40) return 'Cerca de metade do limite diário';
  if (percent >= 15) return 'Moderado';
  return 'Baixo';
}

export function riskLabel(level: RiskLevel, language: AppLanguage): string {
  if (language === 'pt') return RISK_LABEL_PT[level];
  if (language === 'en') return RISK_LABEL_EN[level] ?? level;
  return level === 'red' ? '不建議購買' : level === 'yellow' ? '請注意成分' : '適合食用';
}

export function localizeDietRecord(record: DietRecord, language: AppLanguage): DietRecord {
  if (language !== 'pt') {
    return libLocalizeDietRecord(record, toLibLanguage(language));
  }
  if (record.lang) return record;
  const text = DIET_RECORD_PT[record.id];
  if (!text) return record;
  return {
    ...record,
    dateString: text.dateString,
    foodName: text.foodName,
    warning_title: text.warningTitle,
    plain_summary: text.plainSummary,
    alternative_advice: text.alternativeAdvice,
  };
}
