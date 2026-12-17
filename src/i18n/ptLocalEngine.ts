import type { HealthQuestionAnswer, LabelAnalysisResult } from '../lib/src/types';
import { CONDITION_NAME_PT, nutrientName } from './bilingual';
import { PHYSICAL_INDICATORS } from '../lib/src/data/conditions';
import { normalizeUnitText } from '../utils/units';

const CONDITION_ADVICE_PT: Record<string, string> = {
  hypertension: 'Controle o sódio (< 2000 mg/dia) e evite molhos ou caldos muito salgados.',
  diabetes: 'Vigie os açúcares adicionados e hidratos refinados para evitar picos de glicemia.',
  hyperlipidemia: 'Reduza gorduras saturadas e trans para proteger o colesterol e os vasos sanguíneos.',
  gout: 'Evite caldos concentrados, miudezas e frutose em excesso para prevenir crises de gota.',
  kidney_disease: 'Controle rigorosamente sódio, fósforo adicionado (fosfatos) e excesso proteico.',
  cardiovascular: 'Evite gorduras trans, carnes processadas e excesso de sal.',
  gerd: 'Modere alimentos picantes, ácidos, cafeína e fritos para evitar refluxo.',
  osteoporosis: 'Garanta bom aporte de cálcio e modere refrigerantes com fosfatos e excesso de sal.',
  peanut_allergy: 'Confirme sempre a lista de ingredientes e avisos de vestígios de amendoim.',
  seafood_allergy: 'Verifique a presença de crustáceos, peixe ou molhos derivados de marisco.',
  lactose_intolerance: 'Confirme se há leite, soro de leite, caseína ou manteiga nos ingredientes.',
  gluten_sensitivity: 'Verifique se contém trigo, cevada, centeio ou aveia não certificada.',
  fatty_liver: 'Limite açúcares simples, frutose e gorduras saturadas.',
  heart_failure: 'Mantenha controlo rigoroso do sódio e evite caldos com muito líquido salgado.',
  iron_anemia: 'Evite tomar chá ou café logo às refeições ricas em ferro.',
  constipation: 'Prefira opções ricas em fibra alimentar e reforce a ingestão de água.',
  insomnia: 'Evite cafeína à tarde e à noite para não prejudicar o sono.',
  migraine: 'Tenha atenção a possíveis gatilhos como cafeína, glutamato (MSG) e queijos curados.',
};

function translateConcernToPt(raw: string): string {
  const s = raw.trim();
  const lower = s.toLowerCase();
  if (/sodium|salt|高鈉|鈉/i.test(s)) {
    return normalizeUnitText(
      s
        .replace(/high sodium/gi, 'Teor elevado de sódio')
        .replace(/sodium/gi, 'Sódio')
        .replace(/salt/gi, 'sal'),
    );
  }
  if (/added sugar|sugar|糖/i.test(lower)) {
    return normalizeUnitText(
      s
        .replace(/high sugar|high added sugar/gi, 'Teor elevado de açúcar')
        .replace(/added sugar/gi, 'Açúcar adicionado')
        .replace(/sugar/gi, 'Açúcar'),
    );
  }
  if (/saturated fat|trans fat|飽和脂肪|反式脂肪/i.test(lower)) {
    return normalizeUnitText(
      s
        .replace(/saturated fat/gi, 'Gordura saturada')
        .replace(/trans fat/gi, 'Gordura trans'),
    );
  }
  if (/peanut|花生/i.test(lower)) return 'Contém amendoim ou derivados (atenção a alergia).';
  if (/seafood|shrimp|fish|crab|蝦|蟹|魚|海鮮/i.test(lower)) return 'Contém marisco ou peixe (atenção a alergia).';
  if (/milk|dairy|lactose|奶|乳/i.test(lower)) return 'Contém leite ou derivados lácteos.';
  if (/wheat|gluten|小麥|麩質/i.test(lower)) return 'Contém trigo ou glúten.';
  if (/caffeine|咖啡因/i.test(lower)) return 'Contém cafeína.';
  return normalizeUnitText(s);
}

/**
 * Traduz o resultado gerado pelo motor offline (`src/lib/server/localAnalysis.ts`) para Português Europeu/Macau.
 */
export function localizeLocalAnalysisToPt(
  result: LabelAnalysisResult,
  conditionIds: string[],
  customCondition: string,
): LabelAnalysisResult {
  if (result.ocr_failed) {
    return {
      ...result,
      warning_title: '🔍 Não foi possível ler os números do rótulo',
      plain_summary:
        'Desculpe, não foi possível ler números nutricionais suficientes neste texto ou fotografia para dar uma avaliação segura. Aproxime a câmara da tabela nutricional com boa luz e tente novamente.',
      alternative_advice:
        'Dicas: ① alise a embalagem ② fotografe a cerca de 15 cm ③ evite reflexos directos.',
      nutrient_facts: [],
    };
  }

  const factSummary = (result.nutrient_facts ?? [])
    .slice(0, 3)
    .map((f) => `${nutrientName(f.name, 'pt')} ${f.value} ${f.unit} (${Math.round(f.percent)}%)`)
    .join(', ');

  let warningTitle = '✅ Adequado para consumo';
  let plainSummary =
    'Os valores nutricionais analisados são equilibrados para o seu perfil e condições seleccionadas.';
  let alternativeAdvice =
    'Continue a preferir alimentos naturais com listas de ingredientes simples.';

  if (result.risk_level === 'red') {
    warningTitle = '⚠️ Não recomendado';
    plainSummary = factSummary
      ? `Este produto apresenta valores críticos para o seu perfil (${factSummary}). É recomendável evitar ou deixar na prateleira.`
      : 'Este produto apresenta carga nutricional ou ingredientes desaconselhados para as suas condições de saúde.';
    alternativeAdvice =
      'Procure uma alternativa na mesma prateleira com menos sódio, menos açúcar adicionado ou menos gordura saturada.';
  } else if (result.risk_level === 'yellow') {
    warningTitle = '🟡 Atenção à porção';
    plainSummary = factSummary
      ? `Pode consumir ocasionalmente em pequenas porções, mas tenha atenção a: ${factSummary}.`
      : 'Pode consumir com moderação, controlando a porção e evitando comer a embalagem toda.';
    alternativeAdvice =
      'Coma metade da porção habitual e acompanhe com água e legumes frescos.';
  } else if (factSummary) {
    plainSummary = `Os valores principais (${factSummary}) estão dentro de limites equilibrados para o seu perfil.`;
  }

  const matchedConditions = conditionIds
    .flatMap((id) => {
      if (id === 'other') {
        const custom = customCondition.trim();
        return custom ? [`Outro: ${custom}`] : [];
      }
      const item = PHYSICAL_INDICATORS.find((c) => c.id === id);
      return item ? [CONDITION_NAME_PT[id] ?? item.name] : [];
    });

  const conditionReminders = conditionIds
    .filter((id) => id !== 'other' && CONDITION_ADVICE_PT[id])
    .map((id) => {
      const item = PHYSICAL_INDICATORS.find((c) => c.id === id);
      return {
        condition: CONDITION_NAME_PT[id] ?? item?.name ?? id,
        icon: '💡',
        advice: CONDITION_ADVICE_PT[id],
      };
    });

  return {
    ...result,
    warning_title: warningTitle,
    plain_summary: plainSummary,
    alternative_advice: alternativeAdvice,
    knowledge_point:
      result.risk_level === 'red'
        ? 'Comparar os valores por 100 g ou 100 mL ajuda a encontrar alternativas muito mais leves.'
        : 'Ler a lista de ingredientes por ordem de peso revela rapidamente açúcares e gorduras ocultas.',
    label_reading_tip:
      'Confirme sempre o número de porções por embalagem antes de calcular o total ingerido.',
    daily_limit_context: factSummary
      ? `Resumo por porção: ${factSummary}.`
      : undefined,
    nutrition_concerns: (result.nutrition_concerns ?? []).map(translateConcernToPt),
    matched_conditions:
      (result.matched_conditions?.length ?? 0) > 0 ? matchedConditions : result.matched_conditions,
    condition_reminders:
      conditionReminders.length > 0 ? conditionReminders : result.condition_reminders,
    nutrient_facts: (result.nutrient_facts ?? []).map((f) => ({
      ...f,
      name: nutrientName(f.name, 'pt'),
    })),
  };
}

/**
 * Resposta offline em Português Europeu / de Macau para Perguntas de Saúde.
 */
export function answerHealthQuestionLocallyPt(question: string): HealthQuestionAnswer {
  const q = question.toLowerCase();

  if (/caf[eé]|cafe[ií]na/.test(q)) {
    return {
      question,
      key_takeaway: 'Se tiver hipertensão, modere o café (1 chávena por dia) e evite ao fim da tarde.',
      answer:
        'A cafeína pode subir temporariamente a tensão arterial. A maioria das pessoas com tensão controlada pode tomar 1 chávena pequena de café simples de manhã, evitando bebidas energéticas ou café à noite.',
      safe_tips: [
        'Prefira café sem açúcar nem natas adicionadas.',
        'Meça a tensão arterial se sentir palpitações após beber café.',
      ],
      voice_script:
        'Se tiver hipertensão, modere o café para no máximo uma chávena de manhã, sem açúcar nem natas, e evite à noite.',
      source: 'smart_health_qa',
    };
  }

  if (/banana|fruta|melancia|a[çc][uú]car|diabet|glic/.test(q)) {
    return {
      question,
      key_takeaway: 'Pode comer fruta com moderação: prefira fruta inteira em porções pequenas.',
      answer:
        'Na diabetes ou glicemia elevada, pode comer cerca de metade de uma banana média ou uma fatia pequena de fruta entre refeições. Evite sumos de fruta, pois perdem a fibra e sobem o açúcar rapidamente.',
      safe_tips: [
        'Coma a fruta inteira e combine com proteína ou frutos secos.',
        'Evite sumos concentrados e frutas em calda.',
      ],
      voice_script:
        'Pode comer fruta em pequenas porções, preferindo fruta inteira em vez de sumos, para evitar subidas rápidas da glicemia.',
      source: 'smart_health_qa',
    };
  }

  if (/tofu|soja|gota|[aá]cido [uú]rico/.test(q)) {
    return {
      question,
      key_takeaway: 'Tofu simples pode ser consumido com moderação mesmo com gota.',
      answer:
        'Estudos recentes mostram que proteínas vegetais como tofu em porções moderadas têm baixo impacto nas crises de gota, ao contrário de caldos de carne, miudezas e marisco. Evite apenas molhos muito salgados.',
      safe_tips: [
        'Beba bastante água ao longo do dia (1500–2000 mL, salvo restrição médica).',
        'Evite caldos concentrados, enchidos e bebidas alcoólicas.',
      ],
      voice_script:
        'Tofu simples em porção moderada costuma ser seguro na gota. Beba bastante água e evite caldos de carne e álcool.',
      source: 'smart_health_qa',
    };
  }

  if (/toranja|grapefruit|medic|rem[eé]dio|tens[aã]o/.test(q)) {
    return {
      question,
      key_takeaway: 'Evite toranja se tomar medicação para a tensão ou colesterol.',
      answer:
        'A toranja (grapefruit) interfere com enzimas intestinais que metabolizam vários medicamentos para hipertensão e estatinas, podendo aumentar os seus efeitos ou efeitos secundários.',
      safe_tips: [
        'Substitua por laranja, maçã ou pera, que não têm esta interacção.',
        'Confirme sempre com o seu médico ou farmacêutico.',
      ],
      voice_script:
        'Evite toranja se tomar medicação para a tensão arterial ou colesterol, pois pode interferir com o medicamento.',
      source: 'smart_health_qa',
    };
  }

  if (/rim|renal|fosfato|pot[aá]ssio/.test(q)) {
    return {
      question,
      key_takeaway: 'Com doença renal, vigie sódio, fosfatos adicionados e potássio.',
      answer:
        'Alimentos processados contêm frequentemente fosfatos ocultos e excesso de sódio que sobrecarregam os rins. Prefira ingredientes frescos e siga as indicações do seu nefrologista sobre líquidos e potássio.',
      safe_tips: [
        'Evite carnes processadas, refrigerantes escuros e caldos em cubo.',
        'Consulte sempre o rótulo à procura da palavra "fosfato".',
      ],
      voice_script:
        'Na doença renal, evite alimentos com fosfatos adicionados e excesso de sódio, dando preferência a ingredientes frescos.',
      source: 'smart_health_qa',
    };
  }

  return {
    question,
    key_takeaway:
      'Prefira alimentos pouco processados, com pouco sódio (< 2000 mg/dia) e pouco açúcar adicionado.',
    answer:
      'No modo offline, as respostas cobrem dúvidas alimentares frequentes. Em geral, verifique primeiro o sódio, os açúcares adicionados e a gordura saturada por 100 g. Para questões clínicas específicas, consulte um médico ou nutricionista.',
    safe_tips: [
      'Compare produtos semelhantes usando a coluna por 100 g ou 100 mL.',
      'Mude para o modo na nuvem nas Definições se quiser respostas personalizadas pela IA.',
    ],
    voice_script:
      'No modo offline, recomendamos comparar produtos por cem gramas, vigiar o sódio e o açúcar adicionado, e consultar o seu médico em caso de dúvida.',
    source: 'smart_health_qa',
  };
}
