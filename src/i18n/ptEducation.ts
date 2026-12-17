import type { AppLanguage } from './types';
import { toLibLanguage } from './types';
import type { KnowledgeCard, QuizQuestion, QuizQuestionText } from '../lib/src/types';
import {
  localizeCard as libLocalizeCard,
  localizeQuestion as libLocalizeQuestion,
  type KnowledgeCardText,
} from '../lib/src/data/educationContentEn';

export const KNOWLEDGE_CARDS_PT: Record<string, KnowledgeCardText> = {
  'card-basics-1': {
    title: 'Por 100 g vs por porção',
    headline: 'Veja a referência, senão os números enganam',
    body: [
      'Os rótulos nutricionais usam geralmente duas referências: "por 100 g" ou "por porção".',
      '"Por 100 g" serve para comparar produtos diferentes em pé de igualdade. "Por porção" indica o que consome numa toma.',
      'Erro mais comum: uma porção nem sempre é a embalagem inteira. Se um pacote tem 3 porções e o comer todo, multiplica os números por três.',
    ],
    tip: 'Procure primeiro "porções por embalagem" e multiplique pelo que vai comer.',
    voiceScript:
      'Ao ler um rótulo nutricional, veja primeiro a referência. Por cem gramas serve para comparar produtos. Por porção é o que come de cada vez. Multiplique sempre pelo número de porções que consumir.',
  },
  'card-basics-2': {
    title: 'Ingredientes por ordem de peso',
    headline: 'Quanto mais cedo aparece, maior a quantidade',
    body: [
      'A lista de ingredientes é obrigada por lei a seguir a ordem decrescente de peso: o que existe em maior quantidade vem primeiro.',
      'Se "açúcar" estiver nos três primeiros lugares, o produto tem bastante açúcar.',
      'Se um ingrediente saudável destacado na publicidade aparecer no fim da lista, a sua quantidade real pode ser mínima.',
    ],
    tip: 'Ler os primeiros cinco ingredientes já revela do que o alimento é realmente feito.',
    voiceScript:
      'Os ingredientes estão ordenados do maior para o menor peso. Se o açúcar estiver nos três primeiros, o alimento tem muito açúcar. Ler os primeiros cinco ingredientes basta para avaliar o produto.',
  },
  'card-basics-3': {
    title: 'Gordura trans 0 não significa zero',
    headline: 'Abaixo de 0.3 g por 100 g pode constar como 0',
    body: [
      'As normas permitem declarar "0 g" quando a gordura trans é inferior a 0.3 g por 100 g.',
      'Logo, "0 g de gordura trans" não garante ausência total — apenas que o teor é reduzido.',
      'Para evitar de verdade, procure na lista de ingredientes "óleo vegetal hidrogenado" ou "margarina".',
    ],
    tip: 'A palavra "hidrogenado" deve deixá-lo alerta.',
    voiceScript:
      'Gordura trans zero no rótulo não significa ausência total. Para evitar de facto, procure na lista de ingredientes a palavra hidrogenado ou margarina.',
  },
  'card-basics-4': {
    title: 'Converter sódio em sal',
    headline: '400 mg de sódio equivalem a cerca de 1 g de sal',
    body: [
      'O rótulo indica "sódio", mas no dia a dia falamos em "sal". Não são exactamente a mesma coisa.',
      'A conta é simples: multiplique os miligramas de sódio por 2.5 para obter os miligramas de sal.',
      'Por exemplo, 400 mg de sódio são cerca de 1 g de sal. A recomendação diária máxima é 5 g de sal (2000 mg de sódio).',
    ],
    tip: 'Multiplique o sódio por 2.5 para visualizar a quantidade de sal.',
    voiceScript:
      'Multiplique o valor de sódio por dois vírgula cinco para saber a quantidade equivalente de sal. Quatrocentos miligramas de sódio correspondem a cerca de um grama de sal.',
  },
  'card-basics-5': {
    title: 'O valor diário de referência',
    headline: 'Essa percentagem baseia-se em 2000 kcal',
    body: [
      'Muitos rótulos incluem uma coluna de "% Valor de Referência Diário".',
      'É calculada para uma dieta padrão de 2000 kcal por dia, embora cada pessoa tenha necessidades diferentes.',
      'Ainda assim é um guia útil: se um nutriente atingir 40% numa só porção, esse valor é elevado.',
    ],
    tip: 'Acima de 20% merece atenção; acima de 40% exige cuidado redobrado.',
    voiceScript:
      'A percentagem do valor diário de referência baseia-se numa dieta de duas mil quilocalorias. Acima de vinte por cento merece atenção e acima de quarenta por cento exige cuidado.',
  },
  'card-dangers-1': {
    title: 'Sódio: o perigo escondido no caldo',
    headline: 'Um pacote de massa instantânea pode ter o sal de um dia inteiro',
    body: [
      'Uma embalagem de massa instantânea costuma conter 1500 a 2500 mg de sódio — quase todo o limite diário.',
      'A maior parte do sódio está no pó de tempero e no caldo. Comer a massa sem beber o caldo reduz o sódio para menos de metade.',
      'Outras armadilhas: caldos de panela quente, molhos escuros, enchidos e fiambre.',
    ],
    tip: 'Comer a massa sem beber o caldo é a forma mais rápida de cortar no sódio.',
    voiceScript:
      'Um pacote de massa instantânea pode conter quase todo o sódio permitido num dia. A maior parte está no tempero e no caldo, por isso evitar beber o caldo reduz bastante o sódio.',
  },
  'card-dangers-2': {
    title: 'Açúcar adicionado: atenção aos disfarces',
    headline: 'Não aparece apenas com o nome "açúcar"',
    body: [
      'O açúcar adicionado pode surgir como sacarose, frutose, xarope de milho rico em frutose, maltodextrina, sumo concentrado ou mel.',
      'Uma bebida doce de copo grande pode ultrapassar 50 g de açúcar adicionado, atingindo o limite diário de uma só vez.',
    ],
    tip: 'Quantos mais nomes de açúcar houver nos ingredientes, maior tende a ser o total.',
    voiceScript:
      'O açúcar adicionado pode aparecer como sacarose, frutose, xarope de glicose, maltodextrina ou sumo concentrado. Quanto mais nomes de açúcar surgirem nos ingredientes, maior será o teor total.',
  },
  'card-dangers-3': {
    title: 'Gordura saturada e gordura trans',
    headline: 'Uma sobe o colesterol; a outra prejudica ainda mais o coração',
    body: [
      'A gordura saturada vem sobretudo de gorduras animais, óleo de palma e óleo de coco.',
      'A gordura trans é industrial e ainda mais nociva para os vasos sanguíneos, surgindo em óleos hidrogenados e fritos.',
      'Veja o número da gordura saturada na tabela e procure "hidrogenado" nos ingredientes.',
    ],
    tip: 'Nem todas as gorduras são iguais — a origem faz toda a diferença.',
    voiceScript:
      'A gordura saturada vem sobretudo de gorduras animais e óleo de palma. A gordura trans é formada na hidrogenação industrial e prejudica ainda mais o coração.',
  },
  'card-dangers-4': {
    title: 'Fósforo e potássio ocultos',
    headline: 'Quem tem doença renal deve vigiar ambos',
    body: [
      'Fósforo e potássio são minerais essenciais, mas quando os rins funcionam mal acumulam-se no organismo.',
      'Alimentos processados contêm frequentemente fosfatos adicionados — carnes processadas, refrigerantes e fiambre.',
      'O potássio abunda em fruta e legumes; quem tem doença renal deve moderar segundo indicação médica.',
    ],
    tip: 'Se vir "fosfato" nos ingredientes, significa que foi adicionado fósforo.',
    voiceScript:
      'Quando a função renal está reduzida, o fósforo e o potássio acumulam-se no organismo. Se vir fosfato na lista de ingredientes, significa que foi adicionado fósforo.',
  },
  'card-dangers-5': {
    title: 'Fibra: o que mais falta fora de casa',
    headline: 'A maioria das pessoas consome menos do que precisa',
    body: [
      'Recomenda-se 25 a 35 g de fibra por dia, mas quem come fora raramente atinge metade.',
      'Troque arroz branco por arroz integral ou cereais integrais, inclua legumes em todas as refeições e coma fruta com casca.',
    ],
    tip: 'Pergunte a si próprio em cada refeição: comi uma porção de legumes?',
    voiceScript:
      'A recomendação diária de fibra é de vinte e cinco a trinta e cinco gramas. Prefira cereais integrais e inclua uma porção de legumes em cada refeição.',
  },
  'card-profiles-1': {
    title: 'Hipertensão: primeiro sódio, depois potássio',
    headline: 'Reduzir o sódio ajuda; o potássio natural também',
    body: [
      'Manter o sódio abaixo de 2000 mg por dia tem impacto directo no controlo da tensão arterial.',
      'O potássio natural de legumes, fruta e cereais integrais ajuda a eliminar o excesso de sódio.',
      'Atenção: se tiver doença renal, não aumente o potássio sem falar com o seu médico.',
    ],
    tip: 'Reduzir o sódio é o primeiro passo; comer mais legumes e fruta é o segundo.',
    voiceScript:
      'Manter o sódio abaixo de dois mil miligramas por dia ajuda muito na hipertensão. Legumes e fruta fornecem potássio que ajuda a equilibrar, salvo se tiver doença renal.',
  },
  'card-profiles-2': {
    title: 'Diabetes: vigie a subida da glicemia',
    headline: 'Alimentos sem açúcar adicionado também podem subir o açúcar no sangue',
    body: [
      'Amidos refinados como pão branco, arroz branco e puré de batata elevam rapidamente a glicemia mesmo sem açúcar adicionado.',
      'Arroz integral, aveia e leguminosas têm mais fibra e permitem uma subida mais suave.',
    ],
    tip: 'Mais fibra significa subida mais lenta; mais refinado significa subida mais rápida.',
    voiceScript:
      'Na diabetes não basta olhar para o açúcar; amidos refinados como pão branco e arroz branco também sobem rapidamente a glicemia. Prefira alimentos ricos em fibra.',
  },
  'card-profiles-3': {
    title: 'Ganho muscular: proteína por caloria',
    headline: 'Não confie apenas nas letras grandes da frente',
    body: [
      'Muitos produtos dizem "rico em proteína" na frente, mas têm muitas calorias e pouca proteína real.',
      'Calcule a proporção proteína/calorias e tenha atenção à maltodextrina e xaropes de milho.',
    ],
    tip: 'Se a proteína representar menos de 30% das calorias, não é realmente hiperproteico.',
    voiceScript:
      'Não confie apenas no rótulo da frente. Verifique quantos gramas de proteína existem em relação às calorias totais e evite maltodextrina em excesso.',
  },
  'card-profiles-4': {
    title: 'Refeições fora de casa equilibradas',
    headline: 'Um acompanhamento de hidratos, uma proteína e um legume',
    body: [
      'Em lojas de conveniência ou refeições rápidas, combine uma fonte de hidratos integrais, uma proteína magra (ovo, peito de frango, soja sem açúcar) e salada ou legumes.',
      'Cuidado com as sopas prontas: uma taça pode ter mais sódio do que o prato principal.',
    ],
    tip: 'Escolha primeiro os legumes e a proteína e deixe os hidratos para o fim.',
    voiceScript:
      'Para comer de forma equilibrada fora de casa, junte um hidrato de carbono, uma proteína magra e uma porção de legumes, evitando sopas muito salgadas.',
  },
  'card-profiles-5': {
    title: 'Estudantes: o truque dos cubos de açúcar',
    headline: 'Divida os gramas de açúcar por 5 para ver em cubos',
    body: [
      'Um cubo de açúcar tem cerca de 5 g. Dividir os gramas de açúcar do rótulo por 5 dá o número de cubos.',
      'Por exemplo, 40 g de açúcar equivalem a 8 cubos. Trocar refrigerantes por água ou chá sem açúcar é o passo mais eficaz.',
    ],
    tip: 'Açúcar ÷ 5 = cubos de açúcar.',
    voiceScript:
      'Um cubo de açúcar tem cerca de cinco gramas. Divida o açúcar do rótulo por cinco para visualizar quantos cubos está a beber.',
  },
  'card-profiles-6': {
    title: 'Crianças: quanto menos aditivos, melhor',
    headline: 'Nomes difíceis de ler costumam ser aditivos',
    body: [
      'As crianças pesam menos, pelo que a mesma porção representa mais aditivos por quilograma de peso.',
      'Vigie corantes artificiais, conservantes e edulcorantes.',
    ],
    tip: 'Os limites de sódio e açúcar das crianças são cerca de 60% dos limites de um adulto.',
    voiceScript:
      'As crianças têm menor peso corporal, por isso devem evitar corantes e aditivos desnecessários. Os limites de sódio e açúcar são cerca de sessenta por cento dos de um adulto.',
  },
  'card-profiles-7': {
    title: 'Adolescentes: o açúcar nas bebidas',
    headline: 'Quanto açúcar tem um chá com leite açucarado?',
    body: [
      'Um copo grande de 700 mL com açúcar normal pode ultrapassar 50 g de açúcar — mais de 10 cubos.',
      'Optar por chá sem açúcar elimina todo o açúcar adicionado de imediato.',
    ],
    tip: 'O limite diário para adolescentes é cerca de 40 g de açúcar adicionado.',
    voiceScript:
      'Uma bebida doce de setecentos mililitros pode ultrapassar cinquenta gramas de açúcar. Escolher chá sem açúcar é a opção mais saudável.',
  },
  'card-shopping-1': {
    title: 'Listas de ingredientes mais curtas são melhores',
    headline: 'Cinco ingredientes ou menos aproximam-se de comida real',
    body: [
      'Quanto maior a lista de ingredientes, maior tende a ser o grau de processamento e aditivos.',
      'Cinco ingredientes reconhecíveis ou menos é um excelente critério rápido no supermercado.',
    ],
    tip: 'Quanto mais nomes não reconhecer, maior motivo para escolher outra opção.',
    voiceScript:
      'Quanto mais curta for a lista de ingredientes, menos processado tende a ser o alimento. Cinco ingredientes reconhecíveis ou menos é um bom critério prático.',
  },
  'card-shopping-2': {
    title: 'Comparar produtos lado a lado',
    headline: 'Compare sempre por 100 g, nunca por porção',
    body: [
      'Algumas marcas definem uma "porção" minúscula para os números parecerem melhores.',
      'Compare sempre pela coluna de 100 g ou 100 mL, olhando primeiro para sódio, açúcar e gordura saturada.',
    ],
    tip: 'Use a coluna de 100 g para comparar marcas com justiça.',
    voiceScript:
      'Para comparar duas marcas de forma justa, use sempre os valores por cem gramas ou cem mililitros, verificando sódio, açúcar e gordura saturada.',
  },
  'card-shopping-3': {
    title: '"Sem açúcar" e "açúcar reduzido" são diferentes',
    headline: 'Sem açúcar tem limite legal; reduzido é apenas menos do que antes',
    body: [
      '"Sem açúcar" exige teor inferior a 0.5 g por 100 mL.',
      '"Açúcar reduzido" significa apenas menos do que a receita original — ainda pode ser bastante doce.',
      '"Sem açúcar adicionado" significa que não foi juntado açúcar, mas mantém os açúcares naturais dos ingredientes.',
    ],
    tip: 'Leia com atenção a diferença entre "sem", "reduzido" e "sem adição".',
    voiceScript:
      'Sem açúcar e açúcar reduzido são diferentes. Sem açúcar segue um limite legal muito baixo, enquanto açúcar reduzido significa apenas menos do que a receita original.',
  },
  'card-shopping-4': {
    title: 'Embalagens grandes nem sempre compensam',
    headline: 'Veja o preço por unidade e quanto vai comer de uma vez',
    body: [
      'Embalagens familiares têm preço por grama mais baixo, mas levam muitas vezes a comer mais numa só vez.',
      'Nos snacks, embalagens individuais ajudam a controlar a porção.',
    ],
    tip: 'Prefira embalagens pequenas se souber que acaba por comer tudo de uma vez.',
    voiceScript:
      'Embalagens grandes podem sair mais baratas ao quilo, mas nos snacks levam frequentemente a comer em excesso. Embalagens pequenas ajudam a controlar a porção.',
  },
  'card-shopping-5': {
    title: 'Como ler os alergénios',
    headline: 'Trate "pode conter" como se contivesse',
    body: [
      'A declaração de alergénios costuma estar logo abaixo dos ingredientes, a negrito.',
      '"Contém amendoim" confirma presença. "Produzido em linha que também processa amendoim" indica risco de contaminação cruzada; em alergias graves, evite ambos.',
      'Atenção a nomes menos óbvios: caseína é leite, glúten vem do trigo e lecitina pode vir de soja.',
    ],
    tip: 'Na dúvida, não compre; fotografe o rótulo e confirme com o seu médico.',
    voiceScript:
      'Procure a declaração de alergénios a negrito abaixo dos ingredientes. Em alergias graves, trate pode conter vestígios com a mesma cautela que contém.',
  },
};

export const QUIZ_QUESTIONS_PT: Record<string, QuizQuestionText> = {
  q1: {
    question: 'Um pacote diz "1 porção = 20 g, 3 porções por embalagem". Comeu o pacote todo — quantas porções comeu?',
    options: ['1 porção', '3 porções', 'Depende do tamanho das bolachas'],
    explanation: 'O rótulo indica 3 porções por embalagem, logo deve multiplicar os valores nutricionais por 3.',
  },
  q2: {
    question: 'Por que ordem são apresentados os ingredientes?',
    options: ['Ordem alfabética', 'Por peso, do maior para o menor', 'Por ordem de entrada na fábrica'],
    explanation: 'Os ingredientes aparecem por ordem decrescente de peso; os primeiros são os que existem em maior quantidade.',
  },
  q3: {
    question: 'O rótulo indica "gordura trans 0 g". Significa que não existe qualquer gordura trans?',
    options: ['Sim, 0 é zero absoluto', 'Não necessariamente — abaixo de 0.3 g por 100 g pode aparecer como 0', 'Depende do fabricante'],
    explanation: 'A lei permite arredondar para 0 abaixo de 0.3 g por 100 g. Verifique se há óleo vegetal hidrogenado nos ingredientes.',
  },
  q4: {
    question: 'A embalagem tem 400 mg de sódio. A quanto sal corresponde aproximadamente?',
    options: ['Cerca de 1 g de sal', 'Cerca de 400 g de sal', 'Não é possível converter'],
    explanation: 'Multiplique os miligramas de sódio por 2.5: 400 × 2.5 = 1000 mg = 1 g de sal.',
  },
  q5: {
    question: 'A percentagem do "Valor de Referência Diário" baseia-se em quantas calorias?',
    options: ['1500 kcal', '2000 kcal', 'Depende do seu peso'],
    explanation: 'É calculada para uma referência padrão de 2000 kcal por dia.',
  },
  q6: {
    question: 'Onde está a maior parte do sódio numa embalagem de massa instantânea?',
    options: ['Na massa', 'Na saqueta de tempero e no caldo', 'Na embalagem'],
    explanation: 'A maior parte do sódio está no tempero e no caldo. Não beber o caldo reduz drasticamente o sódio.',
  },
  q7: {
    question: 'Qual destes NÃO é um açúcar adicionado?',
    options: ['Xarope de milho rico em frutose', 'Maltodextrina', 'O amido natural do arroz integral'],
    explanation: 'Açúcar adicionado é o açúcar posto durante o fabrico; o amido natural do arroz integral não é açúcar adicionado.',
  },
  q8: {
    question: 'Para evitar gordura trans, que palavra deve vigiar nos ingredientes?',
    options: ['"Hidrogenado"', '"Natural"', '"Vegetal"'],
    explanation: 'Óleo vegetal hidrogenado é a principal fonte de gordura trans industrial.',
  },
  q9: {
    question: 'Ver "fosfato" nos ingredientes significa que o alimento…',
    options: ['Contém fósforo adicionado', 'Tem muito cálcio', 'É 100% natural'],
    explanation: 'Fosfatos são aditivos frequentes em processados e exigem cuidado em pessoas com doença renal.',
  },
  q10: {
    question: 'Qual o nutriente que mais falta a quem faz muitas refeições fora de casa?',
    options: ['Sódio', 'Fibra alimentar', 'Gordura saturada'],
    explanation: 'Comer fora costuma ter poucos legumes e poucos cereais integrais, levando a défice de fibra.',
  },
  q11: {
    question: 'A frente diz "rico em proteína". O que deve confirmar atrás?',
    options: ['Apenas os gramas de proteína', 'A proporção de proteína face às calorias totais', 'O peso da embalagem'],
    explanation: 'Veja quanta proteína existe em relação às calorias; menos de 30% das calorias em proteína não é verdadeiramente hiperproteico.',
  },
  q12: {
    question: 'Uma bebida tem 40 g de açúcar. A quantos cubos de açúcar equivale aproximadamente?',
    options: ['4 cubos', '8 cubos', '40 cubos'],
    explanation: 'Cada cubo tem cerca de 5 g: 40 ÷ 5 = 8 cubos de açúcar.',
  },
  q13: {
    question: 'Para comparar duas bebidas com rigor, que coluna deve usar?',
    options: ['Por porção', 'Por 100 g (ou 100 mL)', 'Pela garrafa inteira'],
    explanation: 'Por 100 g ou 100 mL é a única referência fixa justa entre marcas.',
  },
  q14: {
    question: 'Qual a diferença entre "sem açúcar" e "açúcar reduzido"?',
    options: ['São exactamente iguais', 'Sem açúcar cumpre limite legal; reduzido é apenas menos do que a receita original', 'Reduzido é menos doce'],
    explanation: '"Sem açúcar" exige teor < 0.5 g por 100 mL; "reduzido" significa apenas redução face à versão normal.',
  },
  b6: {
    question: 'A embalagem mostra "por 100 g" e "por porção". Qual deve consultar?',
    options: ['Só por porção', 'Ambos: por porção mostra o que come; por 100 g compara marcas', 'Só por 100 g'],
    explanation: 'Por porção diz quanto ingere numa toma; por 100 g permite comparar produtos de marcas diferentes.',
  },
  b7: {
    question: 'Diz "zero gordura trans". Significa zero absoluto?',
    options: ['Sem dúvida zero', 'Abaixo de 0.3 g/100 g pode indicar zero, logo podem existir vestígios', 'Depende do açúcar'],
    explanation: 'Se os ingredientes incluírem óleo vegetal hidrogenado ou margarina, pode haver pequenas quantidades acumuláveis.',
  },
  b8: {
    question: 'Qual a diferença entre "consumir de preferência antes de" e "data limite de consumo"?',
    options: ['São iguais', 'Preferência antes refere-se a qualidade fechada; data limite é o último dia seguro para consumo', 'Data limite é data de fabrico'],
    explanation: 'Após a data limite de consumo não deve consumir o alimento; depois de aberto, siga as instruções de conservação.',
  },
  b9: {
    question: 'Um snack indica "1 porção = 25 g, 4 porções por embalagem, 130 kcal". Se comer tudo, quantas calorias ingere?',
    options: ['130 kcal', '520 kcal', '260 kcal'],
    explanation: '130 × 4 = 520 kcal. Leia sempre o número de porções por embalagem.',
  },
  b10: {
    question: 'Duas bolachas: marca A tem 300 mg de sódio/100 g e marca B tem 620 mg/100 g. O que conclui?',
    options: ['São idênticas', 'Para o mesmo peso, B tem o dobro do sal — A é melhor escolha', 'B sabe melhor'],
    explanation: 'Comparar produtos semelhantes na mesma prateleira é o hábito mais eficaz.',
  },
  r1: {
    question: 'O que indica a coluna "% Valor Diário" no rótulo?',
    options: ['Quanto do limite diário esta porção ocupa', 'Qualidade do sabor', 'Classificação face a outros alimentos'],
    explanation: 'Mostra que percentagem da dose diária recomendada corresponde a uma porção.',
  },
  r2: {
    question: 'Um rótulo diz "sódio 800 mg, 40% Valor Diário". Como foi calculado 40%?',
    options: ['Ao acaso', '800 ÷ 2000 (limite diário adulto) = 40%', '800 ÷ 800 = 100%'],
    explanation: 'O limite diário de referência para o sódio é 2000 mg, logo 800 ÷ 2000 = 40%.',
  },
  r3: {
    question: 'Uma porção tem 5 g de açúcar (limite diário 50 g). O que significa?',
    options: ['Desprezável', 'Ocupa 10% do limite diário; 5 porções atingem quase todo o limite', 'Já excedeu'],
    explanation: '5 ÷ 50 = 10%. Tenha atenção a quantas porções come de facto.',
  },
  r4: {
    question: 'Para comparar marcas com tamanhos de porção diferentes, que coluna usar?',
    options: ['Por porção', 'Por 100 g', 'Por embalagem'],
    explanation: 'Por 100 g é uma base fixa independente da definição de porção de cada marca.',
  },
  r5: {
    question: 'Um rótulo indica "energia 2100 kJ". A quantas kcal corresponde aproximadamente?',
    options: ['2100 kcal', 'Cerca de 500 kcal', 'Cerca de 210 kcal'],
    explanation: '1 kcal ≈ 4.184 kJ, logo 2100 ÷ 4.184 ≈ 502 kcal.',
  },
  r6: {
    question: 'O rótulo diz "hidratos de carbono 60 g" e "açúcares 8 g". Os 8 g estão incluídos nos 60 g?',
    options: ['Não, são separados', 'Sim, os açúcares fazem parte dos hidratos de carbono', 'Depende'],
    explanation: 'Os hidratos de carbono englobam amidos e açúcares.',
  },
  r7: {
    question: 'Qual é mais directamente prejudicial para o coração: gordura saturada ou gordura trans?',
    options: ['Gordura saturada', 'Gordura trans', 'Exactamente igual'],
    explanation: 'A gordura trans sobe o mau colesterol e baixa o bom colesterol ao mesmo tempo.',
  },
  r8: {
    question: 'As percentagens da tabela baseiam-se numa porção ou na embalagem inteira?',
    options: ['Embalagem inteira', 'Numa porção', 'Depende do peso'],
    explanation: 'Por norma referem-se a uma porção; se comer tudo, multiplique pelo número de porções.',
  },
  r9: {
    question: 'A fibra alimentar mostra 0 g. Significa que não tem fibra nenhuma?',
    options: ['Zero absoluto', 'Abaixo do limite de declaração pode aparecer 0', 'É erro'],
    explanation: 'Quantidades vestigiais podem ser arredondadas a 0; procure legumes e cereais integrais.',
  },
  r10: {
    question: 'Porque muitos rótulos não mostram "% Valor Diário" para a proteína?',
    options: ['A legislação não exige por defeito', 'Porque não tem sabor', 'Porque não importa'],
    explanation: 'A regulamentação apenas exige percentagem diária obrigatória para alguns nutrientes chave.',
  },
  d6: {
    question: 'Os ingredientes incluem "xarope de milho rico em frutose". Como interpretar?',
    options: ['É natural e inofensivo', 'É açúcar adicionado muito comum em bebidas', 'É fibra'],
    explanation: 'Conta integralmente como açúcar adicionado para o limite diário.',
  },
  d7: {
    question: 'O rótulo indica "óleo vegetal hidrogenado". O que significa?',
    options: ['Óleo mais saudável', 'Pode gerar gordura trans prejudicial aos vasos sanguíneos', 'É azeite'],
    explanation: 'A hidrogenação parcial pode originar gorduras trans.',
  },
  d8: {
    question: 'Uma lista de ingredientes mais curta é geralmente melhor?',
    options: ['Sim, indica menor processamento', 'O comprimento nunca importa', 'Mais longa é mais nutritiva'],
    explanation: 'Dentro da mesma categoria, listas mais curtas tendem a significar menos aditivos.',
  },
  d9: {
    question: 'Deve preocupar-se com "glutamato monossódico" (MSG)?',
    options: ['Evitar totalmente', 'Realça o sabor, mas fornece sódio — vigie o sódio total', 'É tóxico'],
    explanation: 'O ponto prático é somar o sódio total do alimento.',
  },
  d10: {
    question: 'Diz "sem açúcar de cana adicionado", mas sabe muito doce. Porquê?',
    options: ['É mentira', 'Pode conter frutose, xaropes ou sumo concentrado', 'Não tem calorias'],
    explanation: 'Leia o painel nutricional e todos os ingredientes para confirmar o açúcar real.',
  },
  n1: {
    question: 'Na massa instantânea, de onde vem a maior parte do sódio?',
    options: ['Da massa', 'Do tempero e do caldo', 'Da caixa'],
    explanation: 'Deixar o caldo no prato reduz mais de metade do sódio.',
  },
  n2: {
    question: 'O limite diário de sódio é 2000 mg. A quanto sal de cozinha equivale?',
    options: ['5 g (cerca de 1 colher de chá)', '20 g', '50 g'],
    explanation: '2000 mg de sódio equivalem a cerca de 5 g de sal.',
  },
  n3: {
    question: 'Porque "não beber o caldo" corta tanto sódio?',
    options: ['O caldo não tem nutrientes', 'O sal dissolve-se no caldo, logo deixá-lo remove grande parte do sódio', 'O caldo tem muita gordura'],
    explanation: 'O sal dissolve-se na água durante a cozedura.',
  },
  n4: {
    question: 'O que significa "baixo teor de sódio"?',
    options: ['Zero sódio', 'Abaixo de um limite legal por 100 g — menor que o normal, mas não ilimitado', 'Pode comer sem limite'],
    explanation: 'Confirme sempre os miligramas reais na tabela.',
  },
  n5: {
    question: 'Quanto açúcar tem aproximadamente uma lata de refrigerante de 330 mL?',
    options: ['Cerca de 3 g', 'Cerca de 30 g (6–7 cubos)', 'Cerca de 100 g'],
    explanation: 'Uma lata fornece 26–33 g de açúcar, mais de metade do limite diário.',
  },
  n6: {
    question: 'Qual a diferença entre "sem açúcar" e "zero açúcar"?',
    options: ['São idênticos', '"Sem açúcar" significa < 0.5 g/100 mL; ambos são limites relativos', 'Só "zero" é sem nada'],
    explanation: 'Água e chá sem açúcar são as únicas bebidas realmente isentas de açúcar.',
  },
  n7: {
    question: 'Sumo de fruta 100% merece atenção ao açúcar?',
    options: ['Não, é natural', 'Sim: perde a fibra e o açúcar absorve rapidamente', 'O açúcar da fruta não conta'],
    explanation: 'Comer a fruta inteira mantém a fibra e sacia mais.',
  },
  n8: {
    question: 'Quando precisa realmente de uma bebida isotónica?',
    options: ['Todos os dias', 'Após suor intenso em exercício > 1 hora ou indicação médica', 'Sempre que tem sede'],
    explanation: 'Para a sede do dia a dia, a água é a melhor opção.',
  },
  n9: {
    question: 'Como o açúcar afecta os dentes vs a glicemia?',
    options: ['Exactamente igual', 'Nos dentes importa a frequência; na glicemia importa a quantidade total', 'Só afecta os dentes'],
    explanation: 'Petiscar doces muitas vezes prejudica os dentes mesmo em pequenas quantidades.',
  },
  n10: {
    question: 'Qual a fonte de sódio mais esquecida?',
    options: ['Sal adicionado em casa', 'Pão, tostas e bolachas que não parecem salgados', 'Fruta'],
    explanation: 'Produtos de padaria contêm frequentemente bastante sódio oculto.',
  },
  pf3: {
    question: 'Quais os dois itens que os seniores devem verificar primeiro?',
    options: ['Calorias e proteína', 'Sódio e açúcar', 'Fibra e vitaminas'],
    explanation: 'Tensão arterial e glicemia são prioridades frequentes, ligadas ao sódio e açúcar.',
  },
  pf4: {
    question: 'Porque os limites de sódio e açúcar para crianças são inferiores?',
    options: ['Têm menor peso corporal', 'Não gostam de sal', 'Não há diferença'],
    explanation: 'As referências ajustam-se ao peso e desenvolvimento infantil.',
  },
  pf5: {
    question: 'Adolescentes muito activos devem vigiar o quê nos rótulos?',
    options: ['Nada', 'Calorias suficientes de refeições reais e evitar açúcar em bebidas', 'Só proteína'],
    explanation: 'Bebidas açucaradas fornecem calorias vazias em excesso.',
  },
  pf6: {
    question: 'O que deve verificar primeiro quem treina?',
    options: ['Proteína e calorias totais', 'Apenas sódio', 'Apenas fibra'],
    explanation: 'Evite carnes processadas ricas em proteína mas cheias de sódio.',
  },
  pf7: {
    question: 'Qual o hábito mais prático para estudantes que comem fora?',
    options: ['Decorar todas as tabelas', 'Ver sódio e açúcar por porção e multiplicar pelo que come', 'Ver só calorias'],
    explanation: 'Demora dez segundos e evita os maiores excessos.',
  },
  pf8: {
    question: 'Na meia-idade, que valores acumulam maior risco ao longo do tempo?',
    options: ['Sódio e gordura saturada', 'Vitamina C', 'Água'],
    explanation: 'Consistência moderada vale mais do que restrições extremas ocasionais.',
  },
  pf9: {
    question: 'As recomendações para o mesmo alimento mudam consoante o perfil?',
    options: ['São iguais', 'Sim — os valores diários dependem da idade e saúde', 'Só do peso'],
    explanation: 'O mesmo alimento pode ser vermelho para um sénior e amarelo para um jovem.',
  },
  pf10: {
    question: 'Qual o melhor hábito de compras para quem tem hipertensão?',
    options: ['Não comprar nada', 'Comparar sempre o sódio entre duas marcas da mesma prateleira', 'Só evitar sopa'],
    explanation: 'Comparar marcas revela opções saborosas com metade do sal.',
  },
  sh3: {
    question: 'Entre um produto mais barato e outro mais caro da mesma categoria, como escolher?',
    options: ['Sempre o mais barato', 'Compare sódio e açúcar por 100 g; a saúde a longo prazo compensa', 'A embalagem mais bonita'],
    explanation: 'Pequenas diferenças diárias acumulam impacto real na saúde.',
  },
  sh4: {
    question: 'Embalagem grande compensa sempre?',
    options: ['Sempre', 'O preço unitário é menor, mas pode acabar por comer em excesso', 'Dura mais'],
    explanation: 'Pergunte quantas vezes vai comer antes de comprar formato familiar.',
  },
  sh5: {
    question: 'Enlatados e refeições congeladas costumam ser ricos em quê?',
    options: ['Sódio', 'Vitaminas', 'Fibra'],
    explanation: 'Compare sempre entre opções da mesma categoria.',
  },
  sh6: {
    question: 'Qual a diferença entre "contém cereais integrais" e "100% integral"?',
    options: ['Nenhuma', '"Contém" pode ser muito pouco; "100%" garante que todo o cereal é integral', '"Contém" tem mais'],
    explanation: 'Verifique a posição do cereal integral na lista de ingredientes.',
  },
  sh7: {
    question: 'Qual a verificação mais rápida ao comprar uma bebida?',
    options: ['Ler a frente', 'Ver o açúcar por 100 mL e multiplicar pelo volume total', 'Ver a cor'],
    explanation: 'Açúcar por 100 mL × volume ÷ 100 dá o açúcar total da garrafa.',
  },
  sh8: {
    question: 'Porque preferir listas de ingredientes curtas?',
    options: ['São mais baratas', 'Indicam menos processamento e menos aditivos', 'Têm sempre mais proteína'],
    explanation: 'É um filtro rápido eficaz na maioria das compras.',
  },
  sh9: {
    question: 'Começar as compras pela secção de frescos muda o carrinho?',
    options: ['Não muda', 'Sim — orienta as compras para refeições em vez de snacks', 'Snacks primeiro poupa tempo'],
    explanation: 'A ordem do percurso influencia o que leva para casa.',
  },
  sh10: {
    question: 'Como reagir a uma promoção "leve 2 pague 1"?',
    options: ['Comprar sempre', 'Perguntar se compraria mesmo sem promoção', 'Ver só a validade'],
    explanation: 'Um desconto num produto desnecessário não poupa nada.',
  },
};

export function localizeCard(card: KnowledgeCard, language: AppLanguage): KnowledgeCard {
  if (language !== 'pt') {
    return libLocalizeCard(card, toLibLanguage(language));
  }
  const text = KNOWLEDGE_CARDS_PT[card.id];
  if (!text) return libLocalizeCard(card, 'en');
  return {
    ...card,
    title: text.title,
    headline: text.headline,
    body: text.body,
    tip: text.tip,
    voiceScript: text.voiceScript,
  };
}

export function localizeQuestion(
  question: QuizQuestion,
  language: AppLanguage,
): QuizQuestion {
  if (language !== 'pt') {
    return libLocalizeQuestion(question, toLibLanguage(language));
  }
  const text = QUIZ_QUESTIONS_PT[question.id];
  if (!text) return libLocalizeQuestion(question, 'en');
  return {
    ...question,
    question: text.question,
    options: text.options,
    explanation: text.explanation,
  };
}
