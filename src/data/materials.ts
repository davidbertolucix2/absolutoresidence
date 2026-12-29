// Material de divulgação para corretores — pasta "Absoluto Residence SC" do Google Drive (YES Construtora).
// As pastas são lidas ao vivo do Drive (api/drive-folders.js): toda pasta nova criada dentro de
// "Absoluto Residence SC" aparece sozinha na aba Material. A lista abaixo só dá descrição e capa
// às pastas conhecidas e serve de reserva se o Drive não responder.
// Para adicionar um destaque ou uma atualização da obra, edite as listas abaixo.

const folder = (id: string) => `https://drive.google.com/drive/folders/${id}`;
const file = (id: string) => `https://drive.google.com/file/d/${id}/view`;

export const DRIVE_ROOT_ID = '1iK9-QZ55adlVK46H233cpEoIp_W4E7tv';
export const DRIVE_ROOT = folder(DRIVE_ROOT_ID);
export const driveFolderUrl = folder;

// Capas usadas, em rodízio, nas pastas novas que ainda não têm capa própria.
export const DEFAULT_COVERS = [
  '/img/academia.jpg',
  '/img/salao-festas.jpg',
  '/img/bangalos.jpg',
  '/img/pizza-wine-bar.jpg',
  '/img/loft-interior.jpg',
  '/img/localizacao-aerea.jpg',
  '/img/cozinha-studio.jpg',
  '/img/apto-2d.jpg',
];

export type MaterialFolder = {
  id: string;
  driveId: string;
  title: string;
  description: string;
  kind: 'obra' | 'imagens' | 'plantas' | 'redes' | 'apresentacao' | 'outro';
  isNew?: boolean;
  url: string;
  cover: string;
};

export const MATERIAL_FOLDERS: MaterialFolder[] = [
  {
    id: 'etapas',
    title: 'Etapas da obra',
    description: 'Fotos e registros do andamento da construção, etapa por etapa.',
    kind: 'obra',
    driveId: '1KMkOL28wZuxL-2NutLtA0gxyw7bMEErg',
    url: folder('1KMkOL28wZuxL-2NutLtA0gxyw7bMEErg'),
    cover: '/img/fachada-frontal.jpg',
  },
  {
    id: 'perspectivas',
    title: 'Perspectivas e imagens',
    description: 'Renders em alta resolução da fachada, tapumes e áreas comuns.',
    kind: 'imagens',
    driveId: '1UjvVDlmlY2d-NKlIe_dA9-Lcdhl2vn95',
    url: folder('1UjvVDlmlY2d-NKlIe_dA9-Lcdhl2vn95'),
    cover: '/img/hero-noturna.jpg',
  },
  {
    id: 'plantas',
    title: 'Plantas baixas',
    description: 'Plantas de todas as tipologias: apartamentos, lofts e pavimento tipo.',
    kind: 'plantas',
    driveId: '1tWfxSo29-lN10M4OB0x0iVTbTSit1uW7',
    url: folder('1tWfxSo29-lN10M4OB0x0iVTbTSit1uW7'),
    cover: '/plantas/planta-pavimento-tipo.jpg',
  },
  {
    id: 'posts',
    title: 'Posts para redes sociais',
    description: 'Artes prontas para Instagram, WhatsApp e status.',
    kind: 'redes',
    driveId: '1FlJFUV51Z54jfjIJVvg7BnpdxIvyz15F',
    url: folder('1FlJFUV51Z54jfjIJVvg7BnpdxIvyz15F'),
    cover: '/img/piscina.jpg',
  },
  {
    id: 'portfolio',
    title: 'Portfólio e vídeos',
    description: 'Folder do empreendimento (PDF) e vídeo de apresentação.',
    kind: 'apresentacao',
    driveId: '1c1fDFQjjkBC-P_rPFQ2yjqhx6jhP5HgM',
    url: folder('1c1fDFQjjkBC-P_rPFQ2yjqhx6jhP5HgM'),
    cover: '/img/hall.jpg',
  },
];

export type MaterialHighlight = { title: string; type: 'video' | 'pdf' | 'imagem'; url: string; note: string };

export const MATERIAL_HIGHLIGHTS: MaterialHighlight[] = [
  {
    title: 'Vídeo — Oportunidade de Investimento',
    type: 'video',
    url: file('1M3I__7zZyWK27cjKMvgYSKr7OjSZY0Sl'),
    note: 'Vídeo curto para enviar a clientes investidores.',
  },
  {
    title: 'Folder do Absoluto (PDF)',
    type: 'pdf',
    url: file('1ImULT8re6x99xHslAZ9cDqyNPaI2K2KL'),
    note: 'Apresentação completa do empreendimento.',
  },
  {
    title: 'Perspectiva diurna — fachada',
    type: 'imagem',
    url: file('1M3UVakkrymR0bT7zbkf3uTu4mKCtPGUW'),
    note: 'Imagem em alta para anúncios e portais.',
  },
];

// Atualizações da obra: a mais recente primeiro.
export type ObraUpdate = { date: string; title: string; text: string; url?: string };

export const OBRA_UPDATES: ObraUpdate[] = [
  {
    date: '2026-12-11',
    title: 'Tabela de vendas 12/2026',
    text: 'Nova tabela publicada: preços atualizados, unidade 606 vendida e box para moto a R$ 42 mil. Já está em Unidades.',
  },
  {
    date: '2026-11-04',
    title: 'Tabela de vendas 11/2026',
    text: 'Nova tabela publicada. Valores e disponibilidade já estão em Unidades.',
  },
  {
    date: '2026-04-02',
    title: 'Folder e vídeo de apresentação',
    text: 'Folder em PDF e vídeo “Oportunidade de Investimento” disponíveis no Portfólio.',
    url: folder('1c1fDFQjjkBC-P_rPFQ2yjqhx6jhP5HgM'),
  },
  {
    date: '2026-03-27',
    title: 'Início dos registros da obra',
    text: 'Pasta de etapas da obra criada. Novas fotos são adicionadas a cada fase.',
    url: folder('1KMkOL28wZuxL-2NutLtA0gxyw7bMEErg'),
  },
];

// ------------------------------------------------------------------ Prime Residence (Campo Bom/RS)
// Pasta "Prime Residence" do Drive da YES (compartilhada por link).
export const PRIME_DRIVE_ROOT_ID = '19g7sOqv7oJ0Be2rAY5e3I4qc9tjCEGFX';
export const PRIME_DRIVE_ROOT = folder(PRIME_DRIVE_ROOT_ID);

export const PRIME_MATERIAL_FOLDERS: MaterialFolder[] = [
  {
    id: 'prime-perspectivas',
    title: 'Perspectivas',
    description: 'Fachada em alta resolução (vertical e horizontal), garagem e vídeo da fachada.',
    kind: 'imagens',
    driveId: '1thK1YAdH0bUyls67zGzn4EaMWYMwaJlj',
    url: folder('1thK1YAdH0bUyls67zGzn4EaMWYMwaJlj'),
    cover: '/prime/galeria/fachada-rua-sm.webp',
  },
  {
    id: 'prime-internas',
    title: 'Internas',
    description: 'Espaço gourmet, kids, deck solarium, fitness, bicicletário e garagem.',
    kind: 'imagens',
    driveId: '1IGOZYz3INTipXDjztjIDFRrOOQ-SN3u0',
    url: folder('1IGOZYz3INTipXDjztjIDFRrOOQ-SN3u0'),
    cover: '/prime/galeria/gourmet-sm.webp',
  },
  {
    id: 'prime-plantas',
    title: 'Projetos humanizados',
    description: 'Planta baixa humanizada do pavimento tipo.',
    kind: 'plantas',
    driveId: '1oD51NUmpV6AdtoE7OSazKJ4ImqdWWEQb',
    url: folder('1oD51NUmpV6AdtoE7OSazKJ4ImqdWWEQb'),
    cover: '/prime/galeria/planta-sm.webp',
  },
  {
    id: 'prime-videos',
    title: 'Vídeos',
    description: 'Vídeos do fitness, espaço kids e bicicletário para status e anúncios.',
    kind: 'apresentacao',
    driveId: '1xn4nxkNEoz_DTNg_yvIhlJ8kdlNo8CoV',
    url: folder('1xn4nxkNEoz_DTNg_yvIhlJ8kdlNo8CoV'),
    cover: '/prime/galeria/fitness-sm.webp',
  },
];

export const PRIME_MATERIAL_HIGHLIGHTS: MaterialHighlight[] = [
  {
    title: 'Tabela de vendas Prime 12/2026 (PDF)',
    type: 'pdf',
    url: file('1AhtMJ0AV2ftLBp87FVMd-Ly30VjxgOuh'),
    note: 'Unidades disponíveis, valores e plano de pagamento (atualizada em 16/12/2026).',
  },
  {
    title: 'Vídeo da fachada',
    type: 'video',
    url: file('19LaZFqZYJn45hxNRdPwDvAnoJn0Mhz4A'),
    note: 'Animação da fachada para enviar a clientes.',
  },
  {
    title: 'Planta baixa humanizada',
    type: 'imagem',
    url: file('1yk408Xm56ou3dMrW3kFMq9YZIfqyvFTv'),
    note: 'Pavimento tipo com os dois apartamentos.',
  },
  {
    title: 'Fachada — perspectiva diurna',
    type: 'imagem',
    url: file('1TzZV5J7F-dlh6Fv5CLW2wzritJWWN6PW'),
    note: 'Imagem vertical em alta, boa para status e stories.',
  },
];

export const PRIME_UPDATES: ObraUpdate[] = [
  {
    date: '2026-12-16',
    title: 'Tabela de vendas Prime 12/2026',
    text: '6 apartamentos disponíveis a R$ 545 mil, entrega prevista para dezembro de 2027. Já está em Unidades e nas propostas.',
  },
  {
    date: '2026-04-07',
    title: 'Renders e vídeos do Prime',
    text: 'Perspectivas, áreas internas, planta humanizada e vídeos disponíveis nas pastas acima.',
    url: folder('19g7sOqv7oJ0Be2rAY5e3I4qc9tjCEGFX'),
  },
];
