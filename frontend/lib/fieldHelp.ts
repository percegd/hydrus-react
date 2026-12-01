export type HelpText = {
  title: string;
  unit: string;
  what: string;
  simulation: string;
};

export const FIELD_HELP: Record<string, HelpText> = {
  "theta_r": {
    title: "θr — Umidade residual",
    unit: "[cm³/cm³]",
    what: "Água presa nos microporos que nem a planta nem a gravidade conseguem retirar.",
    simulation: "Define o limite inferior de umidade do solo na curva de retenção.",
  },
  "theta_s": {
    title: "θs — Umidade de saturação",
    unit: "[cm³/cm³]",
    what: "Umidade quando todos os poros estão cheios de água (próxima à porosidade total).",
    simulation: "Define quanta água o solo consegue armazenar antes de drenar ou escoar na superfície.",
  },
  "alpha": {
    title: "α — Parâmetro de entrada de ar",
    unit: "[1/cm]",
    what: "Relacionado à sucção em que os maiores poros começam a esvaziar.",
    simulation: "Valores maiores indicam solos que drenam mais rápido (arenosos); valores menores retêm água por mais tempo.",
  },
  "n": {
    title: "n — Índice de forma da curva",
    unit: "[-]",
    what: "Representa a uniformidade do tamanho dos poros do solo.",
    simulation: "Controla a inclinação da curva de retenção: quanto maior, mais rápida é a transição entre solo úmido e seco.",
  },
  "ks": {
    title: "Ks — Condutividade hidráulica saturada",
    unit: "[cm/dia]",
    what: "Velocidade máxima de movimento da água quando o solo está saturado.",
    simulation: "Controla a infiltração e a drenagem profunda; Ks baixo sob chuva intensa gera escoamento superficial.",
  },
  "bulk_density": {
    title: "ρb — Densidade do solo",
    unit: "[g/cm³]",
    what: "Massa de solo seco por volume; reflete o grau de compactação.",
    simulation: "Entra no cálculo de adsorção dos nutrientes: maior densidade aumenta a retenção de nutrientes adsorvíveis.",
  },
  "domain_depth": {
    title: "Profundidade do perfil simulado",
    unit: "[cm]",
    what: "Profundidade total da coluna de solo avaliada na simulação.",
    simulation: "Define até onde o movimento da água e dos nutrientes é acompanhado (200 cm permite observar lixiviação profunda).",
  },
  "obs_depths": {
    title: "Profundidades acompanhadas nos gráficos",
    unit: "[cm]",
    what: "Profundidades onde o modelo registra a umidade e a concentração ao longo do tempo.",
    simulation: "Afeta apenas os gráficos temporais θ(t) e C(t), sem alterar o cálculo do balanço.",
  },
  "crop_name": {
    title: "Cultura agrícola",
    unit: "",
    what: "Identifica a cultura do cenário e permite carregar parâmetros prontos do catálogo.",
    simulation: "Serve apenas para organização e relatórios; o cálculo usa os valores de raiz, Kc e limiares abaixo.",
  },
  "root_depth": {
    title: "Profundidade radicular",
    unit: "[cm]",
    what: "Profundidade efetiva onde as raízes extraem água e nutrientes.",
    simulation: "Delimita a zona radicular: o balanço separa o que permanece na raiz, o que desce abaixo dela no perfil e o que sai pelo fundo.",
  },
  "kc": {
    title: "Coeficiente de cultura (Kc)",
    unit: "[-]",
    what: "Relação entre a demanda hídrica da cultura e a evapotranspiração de referência (ET0).",
    simulation: "Multiplica a ET0 para definir a demanda de transpiração; Kc maior seca o perfil mais rápido.",
  },
  "fed_h1": {
    title: "Anaerobiose (encharcado)",
    unit: "[cm c.a.]",
    what: "Potencial acima do qual o excesso de água impede a respiração das raízes.",
    simulation: "Quando o solo fica mais úmido que esse limite, a absorção radicular zera.",
  },
  "fed_h2": {
    title: "Aeração ótima",
    unit: "[cm c.a.]",
    what: "Potencial a partir do qual o solo tem boa aeração para a cultura.",
    simulation: "Entre a anaerobiose e este ponto a absorção sobe até 100% da capacidade da planta.",
  },
  "fed_h3": {
    title: "Início do estresse hídrico",
    unit: "[cm c.a.]",
    what: "Sucção a partir da qual o solo retém água com mais força e a planta reduz a transpiração.",
    simulation: "Abaixo desse ponto a absorção cai progressivamente conforme o solo seca.",
  },
  "fed_h4": {
    title: "Murcha permanente",
    unit: "[cm c.a.]",
    what: "Sucção limite em que a planta não consegue mais extrair água do solo.",
    simulation: "Além desse limite, a transpiração e a absorção de nutrientes zeram.",
  },
  "dose_tab": {
    title: "Dose do nutriente",
    unit: "[kg/ha]",
    what: "Quantidade de nutriente elementar aplicada por hectare (use o botão de fertilizante comercial para converter dose bruta).",
    simulation: "Define a massa total de nutriente que entra na simulação.",
  },
  "kd_tab": {
    title: "Kd — Coeficiente de adsorção",
    unit: "[cm³/g]",
    what: "Mede quanto do nutriente fica retido nas partículas do solo em vez de livre na solução.",
    simulation: "Vem da literatura conforme a textura do solo e pode ser editado; Kd próximo de 0 (como nitrato) acompanha a água, enquanto Kd alto retém o nutriente.",
  },
  "disp_tab": {
    title: "Dispersividade (λ)",
    unit: "[cm]",
    what: "Grau de espalhamento do soluto ao atravessar os poros do solo (padrão: 0,1 × profundidade do perfil).",
    simulation: "Valores maiores espalham a pluma de nutriente no perfil e antecipam a chegada ao fundo.",
  },
  "res_tab": {
    title: "Teor residual inicial",
    unit: "[mg/dm³]",
    what: "Concentração do nutriente já presente no solo antes da adubação (análise de solo).",
    simulation: "Soma-se à massa inicial no perfil e entra nos gráficos e no balanço total.",
  },
  "release_type": {
    title: "Liberação do fertilizante",
    unit: "",
    what: "Convencional disponibiliza toda a dose de uma vez; controlada libera aos poucos ao longo do tempo.",
    simulation: "A liberação controlada reduz picos de concentração logo após a aplicação e diminui perdas em chuvas fortes iniciais.",
  },
  "release_days": {
    title: "Duração da liberação",
    unit: "[dias]",
    what: "Prazo estimado para o fertilizante de liberação controlada disponibilizar o nutriente.",
    simulation: "Define a janela de liberação gradual no solo; vale apenas para liberação controlada.",
  },
  "placement_mode": {
    title: "Posicionamento do adubo",
    unit: "",
    what: "Onde o fertilizante é aplicado: superfície, sulco, camada personalizada ou via fertirrigação.",
    simulation: "Define em qual camada do perfil a dose é colocada (ou se entra dissolvida na água de irrigação).",
  },
  "z_top": {
    title: "De (profundidade inicial)",
    unit: "[cm]",
    what: "Topo da camada onde o adubo é incorporado.",
    simulation: "Junto com o campo 'Até', define a faixa de aplicação personalizada.",
  },
  "z_bottom": {
    title: "Até (profundidade final)",
    unit: "[cm]",
    what: "Base da camada onde o adubo é incorporado.",
    simulation: "Deve ser maior que a profundidade inicial; aplicar abaixo da raiz aumenta a perda por lixiviação.",
  },
  "fert_pulse": {
    title: "Duração da injeção",
    unit: "[dias]",
    what: "Por quantos dias o nutriente é injetado na água de irrigação.",
    simulation: "A concentração na água é calculada automaticamente pela dose dividida pela lâmina nesse período.",
  },
  "rain_mm": {
    title: "Lâmina de chuva / irrigação",
    unit: "[mm]",
    what: "Volume de água aplicado em um evento único.",
    simulation: "Impulsiona a frente de molhamento e o deslocamento dos nutrientes pelo perfil.",
  },
  "moisture": {
    title: "Umidade prévia do solo",
    unit: "[% do intervalo residual→CC]",
    what: "Quão úmido o solo está antes do início da simulação (100% equivale à capacidade de campo).",
    simulation: "Solo mais úmido drena e movimenta nutrientes mais rápido desde o início; solo mais seco retém parte da água aplicada.",
  },
  "seasonal_moisture": {
    title: "Umidade inicial do perfil",
    unit: "[% do intervalo residual→CC]",
    what: "Estado inicial de umidade no primeiro dia da série (100% = capacidade de campo).",
    simulation: "Começar na capacidade de campo (100%) é o padrão quando não há medição de campo, evitando ganho artificial de armazenamento no balanço.",
  },
  "total_days": {
    title: "Duração da simulação",
    unit: "[dias]",
    what: "Número de dias simulados após a aplicação da lâmina de água.",
    simulation: "Define o horizonte de acompanhamento da drenagem e do movimento do nutriente.",
  },
  "et0": {
    title: "ET0 — Evapotranspiração de referência",
    unit: "[mm/dia]",
    what: "Demanda evaporativa diária da atmosfera no período.",
    simulation: "Controla a perda de água por evaporação do solo e transpiração da cultura.",
  },
  "evap": {
    title: "Evaporação do solo",
    unit: "[mm/dia]",
    what: "Taxa diária de água perdida direto da superfície do solo (0 = calculada automaticamente a partir da ET0).",
    simulation: "Reduz a umidade nas camadas superficiais e compõe o balanço hídrico.",
  },
  "transp": {
    title: "Transpiração",
    unit: "[mm/dia]",
    what: "Taxa diária de água absorvida pelas raízes (0 = calculada automaticamente a partir da ET0 e do Kc).",
    simulation: "Impulsiona a absorção passiva de nutrientes pela cultura.",
  },
  "app_day": {
    title: "Dia da aplicação do fertilizante",
    unit: "[dias]",
    what: "Dia em que a adubação ocorre (0 = início da simulação; na série climática, dia do ano de 1 a 365).",
    simulation: "Define se as chuvas acontecem antes ou depois de o nutriente estar no solo.",
  },
  "print_days": {
    title: "Dias de leitura",
    unit: "[dias]",
    what: "Dias da simulação em que os perfis de umidade e concentração são desenhados nos gráficos.",
    simulation: "Preenchido automaticamente conforme o período. Alterar este campo muda apenas os gráficos, não o cálculo.",
  },
  "sim_period": {
    title: "Período da simulação",
    unit: "",
    what: "Data inicial e final consideradas no cálculo.",
    simulation: "Nos polos climáticos é possível simular até 2 anos (repetindo o ano climático); em planilhas próprias, o limite é o tamanho da série enviada.",
  },
  "water_series": {
    title: "Série climática do polo",
    unit: "",
    what: "Dados diários reais de chuva e ET0 (NASA POWER) para o polo selecionado, em anos seco, médio ou chuvoso.",
    simulation: "Aplica os eventos diários reais no perfil ao longo do período escolhido.",
  },
  "water_upload": {
    title: "Upload de série diária",
    unit: "",
    what: "Planilha própria (.xlsx, .xls ou .csv) com coluna de chuva diária (mm) e ET0 opcional (mm/dia).",
    simulation: "Usa os dados da sua área ou estação meteorológica no lugar da série do polo.",
  },
  "crop_start_mode": {
    title: "Situação da cultura no início",
    unit: "",
    what: "Indica se o plantio acontece durante a simulação, se a cultura já está instalada ou se é perene adulta.",
    simulation: "Define o estádio inicial da cultura (demanda hídrica e profundidade de raiz) no primeiro dia simulado.",
  },
  "crop_age_dap": {
    title: "Idade no início",
    unit: "[dias após plantio]",
    what: "Há quantos dias a cultura foi plantada ou brotou quando a simulação começa.",
    simulation: "Ajusta o ponto de partida do ciclo da cultura no primeiro dia da simulação.",
  },
  "after_harvest": {
    title: "Solo nu após a colheita",
    unit: "",
    what: "Após o fim do ciclo da cultura, a superfície volta a se comportar como solo nu (transpiração zero e evaporação direta).",
    simulation: "Vale quando o Kc dual está ativado; desligado, a transpiração continua durante todo o período.",
  },
};
