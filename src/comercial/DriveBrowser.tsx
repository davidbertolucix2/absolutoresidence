// Material do Drive aberto dentro do CRM: navegar pelas pastas, ver fotos, vídeos e PDFs,
// baixar e compartilhar (WhatsApp, status, Instagram, Facebook) sem sair do sistema.
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, Copy, Download, FileText, Folder, Image as ImageIcon, Loader2, MessageCircle, Play, Share2, X } from 'lucide-react';

export type DriveItem = { id: string; name: string; folder: boolean; mimeType: string | null; size: number | null; modifiedTime: string | null; modifiedLabel?: string | null };
type Kind = 'pasta' | 'imagem' | 'video' | 'pdf' | 'arquivo';

export function kindOf(item: DriveItem): Kind {
  if (item.folder) return 'pasta';
  const mime = item.mimeType || '';
  const ext = item.name.split('.').pop()?.toLowerCase() || '';
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'heic', 'gif'].includes(ext)) return 'imagem';
  if (mime.startsWith('video/') || ['mp4', 'mov', 'm4v', 'webm', 'avi'].includes(ext)) return 'video';
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  return 'arquivo';
}

const thumb = (id: string, w = 600) => `/api/drive-file?id=${id}&w=${w}`;
const cleanName = (name: string) => name.replace(/\.[a-z0-9]{2,4}$/i, '');
export const shareLink = (item: DriveItem) => `${window.location.origin}/m/${item.id}?t=${encodeURIComponent(cleanName(item.name))}&k=${kindOf(item)}`;
const directDownload = (id: string) => `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;

async function fetchFolder(id: string): Promise<DriveItem[]> {
  const res = await fetch(`/api/drive-folders?folder=${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error('Não foi possível ler a pasta do Drive.');
  const body = (await res.json()) as { items?: DriveItem[] };
  const items = Array.isArray(body.items) ? body.items : [];
  return items.sort((a, b) => Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name, 'pt-BR', { numeric: true }));
}

/** Baixa o arquivo pelo próprio site, para poder compartilhar como arquivo. Imagens vão em 2000px. */
async function asFile(item: DriveItem): Promise<File | null> {
  const kind = kindOf(item);
  const url = kind === 'imagem' ? thumb(item.id, 2000) : `/api/drive-file?id=${item.id}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const blob = await res.blob();
  const name = kind === 'imagem' ? `${cleanName(item.name)}.jpg` : item.name;
  return new File([blob], name, { type: blob.type || 'application/octet-stream' });
}

const isMobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

function ShareBar({ item, onToast }: { item: DriveItem; onToast: (text: string) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const link = shareLink(item);
  const title = cleanName(item.name);
  const text = `Absoluto Residence · ${title}\n${link}`;

  const shareFile = async (target: string) => {
    setBusy(target);
    try {
      const file = await asFile(item);
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title, text: target === 'WhatsApp' ? text : undefined });
        return;
      }
      if (file) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
      } else window.open(directDownload(item.id), '_blank', 'noopener');
      onToast(
        isMobile()
          ? `Arquivo baixado. Abra o ${target} e escolha o arquivo da galeria.`
          : `Arquivo baixado. No computador o ${target} não recebe arquivos direto do navegador: envie pelo celular ou pelo app.`,
      );
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') onToast('Não deu para compartilhar o arquivo. Tente baixar.');
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Copie o link:', link);
    }
  };

  const btn = 'inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition hover:brightness-110 disabled:opacity-60';
  const spin = (key: string, icon: JSX.Element) => (busy === key ? <Loader2 size={16} className="animate-spin" /> : icon);
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <button type="button" className={`${btn} bg-[#25d366] text-[#0b2716]`} disabled={!!busy} onClick={() => (isMobile() ? shareFile('WhatsApp') : window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener'))}>
        {spin('WhatsApp', <MessageCircle size={16} />)} WhatsApp
      </button>
      <button type="button" className={`${btn} bg-[#128c7e] text-white`} disabled={!!busy} onClick={() => shareFile('Status do WhatsApp')}>
        {spin('Status do WhatsApp', <Play size={16} />)} Status
      </button>
      <button type="button" className={`${btn} bg-gradient-to-r from-[#f58529] via-[#dd2a7b] to-[#8134af] text-white`} disabled={!!busy} onClick={() => shareFile('Instagram')}>
        {spin('Instagram', <ImageIcon size={16} />)} Instagram
      </button>
      <a className={`${btn} bg-[#1877f2] text-white`} href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`} target="_blank" rel="noreferrer">
        <Share2 size={16} /> Facebook
      </a>
      <button type="button" className={`${btn} bg-white/10`} disabled={!!busy} onClick={() => shareFile('app')}>
        {spin('app', <Share2 size={16} />)} Mais opções
      </button>
      <a className={`${btn} bg-white/10`} href={kindOf(item) === 'imagem' ? `${thumb(item.id, 2000)}&download=1&name=${encodeURIComponent(`${cleanName(item.name)}.jpg`)}` : directDownload(item.id)}>
        <Download size={16} /> Baixar
      </a>
      <button type="button" className={`${btn} bg-white/10`} onClick={copy}>
        {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copiado' : 'Copiar link'}
      </button>
    </div>
  );
}

function Viewer({ items, index, onIndex, onClose }: { items: DriveItem[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const item = items[index];
  const [toast, setToast] = useState('');
  const kind = kindOf(item);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && index < items.length - 1) onIndex(index + 1);
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, items.length, onClose, onIndex]);
  useEffect(() => setToast(''), [index]);

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black/95" role="dialog" aria-modal="true" aria-label={item.name}>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <p className="truncate text-sm font-semibold">{cleanName(item.name)}</p>
        <div className="flex items-center gap-3">
          <span className="text-xs text-[color:var(--ov-muted)]">
            {index + 1} / {items.length}
          </span>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-full bg-white/10 p-2">
            <X size={18} />
          </button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
        {kind === 'imagem' ? (
          <img key={item.id} src={thumb(item.id, 1800)} alt={item.name} className="max-h-full max-w-full rounded-lg object-contain" />
        ) : (
          <iframe key={item.id} title={item.name} src={`https://drive.google.com/file/d/${item.id}/preview`} allow="autoplay; fullscreen" allowFullScreen className="h-full w-full max-w-5xl rounded-lg bg-black" />
        )}
        {index > 0 ? (
          <button type="button" aria-label="Anterior" onClick={() => onIndex(index - 1)} className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3">
            <ArrowLeft size={18} />
          </button>
        ) : null}
        {index < items.length - 1 ? (
          <button type="button" aria-label="Próximo" onClick={() => onIndex(index + 1)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3">
            <ChevronRight size={18} />
          </button>
        ) : null}
      </div>
      <div className="space-y-2 px-3 pb-5 pt-3">
        <ShareBar item={item} onToast={setToast} />
        {toast ? <p className="text-center text-xs text-[color:var(--ov-gold-2)]">{toast}</p> : null}
      </div>
    </div>
  );
}

function Tile({ item, onOpen }: { item: DriveItem; onOpen: () => void }) {
  const kind = kindOf(item);
  const [broken, setBroken] = useState(false);
  return (
    <button type="button" onClick={onOpen} className="ov-card group block overflow-hidden text-left">
      <div className="relative grid aspect-square place-items-center overflow-hidden bg-black/30">
        {kind === 'pasta' ? (
          <Folder size={44} className="text-[color:var(--ov-gold)]" />
        ) : broken ? (
          kind === 'pdf' ? <FileText size={40} className="text-[color:var(--ov-muted)]" /> : <ImageIcon size={40} className="text-[color:var(--ov-muted)]" />
        ) : (
          <img src={thumb(item.id, 500)} alt="" loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        )}
        {kind === 'video' ? (
          <span className="absolute inset-0 grid place-items-center">
            <span className="rounded-full bg-black/60 p-3">
              <Play size={20} />
            </span>
          </span>
        ) : null}
        {kind === 'pdf' ? <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold">PDF</span> : null}
      </div>
      <p className="truncate px-3 py-2.5 text-xs font-medium">{kind === 'pasta' ? item.name : cleanName(item.name)}</p>
    </button>
  );
}

/** Navegador de uma pasta do Drive (e subpastas) dentro do CRM. */
export function DriveBrowser({ rootId, rootName, onClose }: { rootId: string; rootName: string; onClose: () => void }) {
  const [trail, setTrail] = useState<{ id: string; name: string }[]>([{ id: rootId, name: rootName }]);
  const [items, setItems] = useState<DriveItem[] | null>(null);
  const [error, setError] = useState('');
  const [viewer, setViewer] = useState<number | null>(null);
  const current = trail[trail.length - 1];

  const load = useCallback(async (id: string) => {
    setItems(null);
    setError('');
    try {
      setItems(await fetchFolder(id));
    } catch (e) {
      setError((e as Error).message);
      setItems([]);
    }
  }, []);

  useEffect(() => {
    void load(current.id);
  }, [current.id, load]);

  const files = (items || []).filter((i) => !i.folder);
  const open = (item: DriveItem) => {
    if (item.folder) setTrail((t) => [...t, { id: item.id, name: item.name }]);
    else setViewer(files.findIndex((f) => f.id === item.id));
  };

  return (
    <div className="ov-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap items-center gap-1 text-sm">
          <button type="button" onClick={onClose} className="inline-flex items-center gap-1 text-[color:var(--ov-muted)] hover:text-[color:var(--ov-cream)]">
            <ArrowLeft size={15} /> Pastas
          </button>
          {trail.map((t, i) => (
            <span key={t.id} className="inline-flex items-center gap-1">
              <ChevronRight size={14} className="text-[color:var(--ov-muted)]" />
              <button type="button" onClick={() => setTrail((tr) => tr.slice(0, i + 1))} className={i === trail.length - 1 ? 'font-semibold' : 'text-[color:var(--ov-muted)] hover:text-[color:var(--ov-cream)]'}>
                {t.name}
              </button>
            </span>
          ))}
        </nav>
        {items ? <span className="text-xs text-[color:var(--ov-muted)]">{files.length} arquivo(s)</span> : null}
      </div>
      {items === null ? (
        <p className="mt-10 flex items-center justify-center gap-2 pb-10 text-sm text-[color:var(--ov-muted)]">
          <Loader2 size={16} className="animate-spin" /> Carregando do Drive…
        </p>
      ) : items.length === 0 ? (
        <p className="py-10 text-center text-sm text-[color:var(--ov-muted)]">{error || 'Pasta vazia.'}</p>
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {items.map((item) => (
            <Tile key={item.id} item={item} onOpen={() => open(item)} />
          ))}
        </div>
      )}
      {viewer !== null && files[viewer] ? <Viewer items={files} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)} /> : null}
    </div>
  );
}

/** Abre um único arquivo do Drive (destaques, atualizações da obra) no visualizador do CRM. */
export function FileViewer({ item, onClose }: { item: DriveItem; onClose: () => void }) {
  return <Viewer items={[item]} index={0} onIndex={() => undefined} onClose={onClose} />;
}

/** Converte um link do Drive em item do visualizador (null se for link de pasta ou de outro site). */
export function driveItemFromUrl(url: string, name: string, type: 'video' | 'pdf' | 'imagem'): DriveItem | null {
  const id = url.match(/\/file\/d\/([\w-]{10,})/)?.[1] || url.match(/[?&]id=([\w-]{10,})/)?.[1];
  if (!id) return null;
  const ext = type === 'video' ? 'mp4' : type === 'pdf' ? 'pdf' : 'jpg';
  return { id, name: `${name}.${ext}`, folder: false, mimeType: null, size: null, modifiedTime: null };
}

export const folderIdFromUrl = (url: string) => url.match(/\/folders\/([\w-]{10,})/)?.[1] || null;
