export type Category = { id: number; name: string; color: string };

// Categorias criadas na primeira vez que o app abre. Dá para adicionar outras em Ajustes.
export const DEFAULT_CATEGORIES: { name: string; color: string }[] = [
  { name: 'Moradia', color: '#6D4C41' },
  { name: 'Contas da casa', color: '#0277BD' },
  { name: 'Saúde', color: '#2E7D32' },
  { name: 'Academia e bem-estar', color: '#00897B' },
  { name: 'Educação', color: '#5E35B1' },
  { name: 'Supermercado', color: '#558B2F' },
  { name: 'Restaurantes', color: '#EF6C00' },
  { name: 'Transporte', color: '#455A64' },
  { name: 'Carro', color: '#37474F' },
  { name: 'Lazer', color: '#D81B60' },
  { name: 'Viagens', color: '#1E88E5' },
  { name: 'Vestuário', color: '#8E24AA' },
  { name: 'Pets', color: '#A1887F' },
  { name: 'Assinaturas', color: '#3949AB' },
  { name: 'Serviços', color: '#7CB342' },
  { name: 'Impostos', color: '#C62828' },
  { name: 'Seguros', color: '#AD1457' },
  { name: 'Juros e tarifas', color: '#B71C1C' },
  { name: 'Outros', color: '#9E9E9E' },
];

// Categoria que o Banco do Brasil coloca na fatura -> categoria do app.
export const BB_CATEGORY_MAP: Record<string, string> = {
  lazer: 'Lazer',
  restaurantes: 'Restaurantes',
  saude: 'Saúde',
  servicos: 'Serviços',
  supermercados: 'Supermercado',
  transporte: 'Transporte',
  vestuario: 'Vestuário',
  viagens: 'Viagens',
  educacao: 'Educação',
  'outros lancamentos': 'Outros',
  'compras parceladas': 'Outros',
};

// Palavras-chave que valem mais do que a categoria do banco.
// As regras que você cria ao corrigir uma categoria valem mais do que estas.
export const KEYWORD_RULES: { pattern: RegExp; category: string }[] = [
  { pattern: /NETFLIX|DISNEY|SPOTIFY|APPLE\.COM|ANTHROPIC|YOUTUBE|PRIME VIDEO|AMAZON PRIME|HBO|MAX\.COM|GLOBOPLAY|DEEZER|ICLOUD|GOOGLE ONE|CHATGPT|OPENAI/, category: 'Assinaturas' },
  { pattern: /PET ?LOVE|PETSUPERMARK|AMERICAN PET|PETZ|COBASI|VETERIN|\bPET\b/, category: 'Pets' },
  { pattern: /UBER|\b99\s?(APP|POP|TAXI)|CABIFY|METRO|BARCAS|MAIS MOBI|RIOCARD|JAE\b/, category: 'Transporte' },
  { pattern: /POSTO|COMBUST|SHELL|IPIRANGA|PETROBRAS|LAVA ?RAPIDO|ESTACION|ESTAPAR|SEM PARAR|VELOE|CONECTCAR|PEDAGIO/, category: 'Carro' },
  { pattern: /IFD\*|IFOOD|RAPPI|ZE DELIVERY/, category: 'Restaurantes' },
  { pattern: /DROGARIA|RAIA|DROGASIL|PACHECO|FARMACIA|PAGUE MENOS/, category: 'Saúde' },
  { pattern: /SEGU(RO|ROS)?\b|SEGU\*|ALLIANZ|PORTO SEGURO|TOKIO|MAPFRE|SULAMERICA|BRADESCO SEG/, category: 'Seguros' },
  { pattern: /MULTA POR ATRASO|JUROS|ENCARGOS|\bIOF\b|ANUIDADE|TARIFA/, category: 'Juros e tarifas' },
  { pattern: /SUPERMERCADO|MERCADO|HORTIFRUTI|ASSAI|ATACADAO|CARREFOUR|PAO DE ACUCAR|GUANABARA|PREZUNIC|MUNDIAL/, category: 'Supermercado' },
  { pattern: /SMARTFIT|SMART FIT|BODYTECH|ACADEMIA|GYMPASS|WELLHUB|TOTALPASS/, category: 'Academia e bem-estar' },
];

export function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
