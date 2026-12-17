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
