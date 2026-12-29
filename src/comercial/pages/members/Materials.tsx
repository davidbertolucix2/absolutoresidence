import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Copy, FileText, FolderOpen, HardHat, Image, MessageCircle, Video } from 'lucide-react';
import { DriveBrowser, FileViewer, driveItemFromUrl, folderIdFromUrl, type DriveItem } from '../../DriveBrowser';
import { primaryBtn, secondaryBtn } from '../../chrome';
import {
  DEFAULT_COVERS,
  DRIVE_ROOT,
  DRIVE_ROOT_ID,
  driveFolderUrl,
  MATERIAL_FOLDERS,
  MATERIAL_HIGHLIGHTS,
  OBRA_UPDATES,
  PRIME_DRIVE_ROOT,
  PRIME_DRIVE_ROOT_ID,
  PRIME_MATERIAL_FOLDERS,
  PRIME_MATERIAL_HIGHLIGHTS,
  PRIME_UPDATES,
  type MaterialFolder,
  type MaterialHighlight,
} from '../../../data/materials';

type LiveFolder = { id: string; name: string };

// Lê as pastas do Drive ao vivo. Pastas conhecidas mantêm descrição e capa; pastas novas entram no fim.
// Se o Drive não responder, mostra a lista cadastrada.
function useDriveFolders() {
  const [folders, setFolders] = useState<MaterialFolder[]>(MATERIAL_FOLDERS);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/drive-folders')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((body: { folders?: LiveFolder[] }) => {
        const list = Array.isArray(body.folders) ? body.folders : [];
        if (cancelled || list.length === 0) return;
        const byId = new Map(list.map((item) => [item.id, item]));
        const known = MATERIAL_FOLDERS.filter((item) => byId.has(item.driveId)).map((item) => ({
          ...item,
          title: byId.get(item.driveId)?.name || item.title,
        }));
        const knownIds = new Set(MATERIAL_FOLDERS.map((item) => item.driveId));
        const fresh = list
          .filter((item) => !knownIds.has(item.id))
          .map<MaterialFolder>((item, index) => ({
            id: item.id,
            driveId: item.id,
            title: item.name,
            description: 'Pasta no Drive da construtora.',
            kind: 'outro',
            isNew: true,
            url: driveFolderUrl(item.id),
            cover: DEFAULT_COVERS[index % DEFAULT_COVERS.length],
          }));
        setFolders([...known, ...fresh]);
        setLive(true);
      })
      .catch(() => {
        /* mantém a lista cadastrada */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { folders, live };
}

const TYPE_ICON: Record<MaterialHighlight['type'], typeof Video> = { video: Video, pdf: FileText, imagem: Image };

function formatDate(iso: string) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

let SHARE_NAME = 'Absoluto Residence';
function whatsappHref(title: string, url: string) {
  return `https://wa.me/?text=${encodeURIComponent(`${SHARE_NAME} · ${title}\n${url}`)}`;
}

function CopyButton({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setDone(true);
      window.setTimeout(() => setDone(false), 1800);
    } catch {
      window.prompt('Copie o link:', url);
    }
  };
  return (
    <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--ov-muted)] hover:text-[color:var(--ov-cream)]">
      {done ? <Check size={14} /> : <Copy size={14} />}
      {done ? 'Copiado' : 'Copiar link'}
    </button>
  );
}

export function MembersMaterials() {
  const { folders: absolutoFolders } = useDriveFolders();
  const [params, setParams] = useSearchParams();
  const isPrime = params.get('empreendimento') === 'prime';
  SHARE_NAME = isPrime ? 'Prime Residence' : 'Absoluto Residence';
  const folders = isPrime ? PRIME_MATERIAL_FOLDERS : absolutoFolders;
  const highlights = isPrime ? PRIME_MATERIAL_HIGHLIGHTS : MATERIAL_HIGHLIGHTS;
  const updates = isPrime ? PRIME_UPDATES : OBRA_UPDATES;
  const rootId = isPrime ? PRIME_DRIVE_ROOT_ID : DRIVE_ROOT_ID;
  const rootUrl = isPrime ? PRIME_DRIVE_ROOT : DRIVE_ROOT;
  const [browse, setBrowse] = useState<{ id: string; name: string } | null>(null);
  const [file, setFile] = useState<DriveItem | null>(null);
  // Abre o link dentro do CRM: pasta no navegador de material, arquivo no visualizador.
  const openLink = (url: string, title: string, type: 'video' | 'pdf' | 'imagem' = 'imagem') => {
    const folderId = folderIdFromUrl(url);
    if (folderId) {
      setBrowse({ id: folderId, name: title });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const item = driveItemFromUrl(url, title, type);
    if (item) setFile(item);
    else window.open(url, '_blank', 'noopener');
  };
  useEffect(() => {
    document.title = 'Material de divulgação — Área do corretor';
  }, []);

  return (
    <div>
      <p className="ov-kicker">Para divulgar</p>
      <h1 className="ov-serif mt-2 text-3xl sm:text-4xl">Material de divulgação</h1>
      <div className="mt-5 flex flex-wrap gap-2">
        {(
          [
            ['absoluto', 'Absoluto · Porto Belo'],
            ['prime', 'Prime · Campo Bom'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setBrowse(null);
              setParams(id === 'prime' ? { empreendimento: 'prime' } : {}, { replace: true });
            }}
            aria-pressed={(id === 'prime') === isPrime}
            className={`rounded-full border px-4 py-2 text-xs font-semibold transition sm:text-sm ${(id === 'prime') === isPrime ? 'border-[color:var(--ov-gold)] bg-[color:var(--ov-gold)]/15 text-[color:var(--ov-cream)]' : 'border-[color:var(--ov-line)] text-[color:var(--ov-muted)] hover:text-[color:var(--ov-cream)]'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={() => setBrowse({ id: rootId, name: 'Todo o material' })} className={`${primaryBtn} inline-flex items-center gap-2`}>
          <FolderOpen size={16} /> Ver todo o material
        </button>
        <a href={whatsappHref('Material de divulgação', rootUrl)} target="_blank" rel="noreferrer" className={`${secondaryBtn} inline-flex items-center gap-2`}>
          <MessageCircle size={16} /> Enviar pasta pelo WhatsApp
        </a>
      </div>

      {browse ? (
        <div className="mt-8">
          <DriveBrowser key={browse.id} rootId={browse.id} rootName={browse.name} onClose={() => setBrowse(null)} />
        </div>
      ) : null}
      {file ? <FileViewer item={file} onClose={() => setFile(null)} /> : null}

      <div className="mt-12 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="ov-serif text-2xl">Pastas</h2>
      </div>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {folders.map((item) => (
          <article key={item.id} className="ov-card overflow-hidden">
            <button type="button" onClick={() => openLink(item.url, item.title)} className="group block w-full text-left">
              <div className="aspect-[16/9] overflow-hidden bg-black/20">
                <img
                  src={item.cover}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <div className="px-5 pt-5">
                <h3 className="flex items-center gap-2 text-lg font-semibold">
                  {item.kind === 'obra' ? <HardHat size={18} className="text-[color:var(--ov-gold)]" /> : <FolderOpen size={18} className="text-[color:var(--ov-gold)]" />}
                  {item.title}
                  {item.isNew ? (
                    <span className="rounded-full bg-[color:var(--ov-gold)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#14110c]">
                      Nova
                    </span>
                  ) : null}
                </h3>
              </div>
            </button>
            <div className="flex items-center justify-between gap-3 px-5 pb-5 pt-4">
              <button type="button" onClick={() => openLink(item.url, item.title)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--ov-gold)]">
                <FolderOpen size={13} /> Abrir aqui
              </button>
              <CopyButton url={item.url} />
            </div>
          </article>
        ))}
      </div>

      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] [&>*]:min-w-0 gap-8 lg:grid-cols-2">
        <section>
          <h2 className="ov-serif text-2xl">Destaques</h2>
          <ul className="mt-5 space-y-3">
            {highlights.map((item) => {
              const Icon = TYPE_ICON[item.type];
              return (
                <li key={item.url} className="ov-card flex items-start gap-4 p-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5 text-[color:var(--ov-gold)]">
                    <Icon size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <button type="button" onClick={() => openLink(item.url, item.title, item.type)} className="text-left font-semibold hover:underline">
                      {item.title}
                    </button>
                    <p className="mt-1 text-sm text-[color:var(--ov-muted)]">{item.note}</p>
                    <div className="mt-2 flex flex-wrap gap-4">
                      <a
                        href={whatsappHref(item.title, item.url)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--ov-muted)] hover:text-[color:var(--ov-cream)]"
                      >
                        <MessageCircle size={14} /> WhatsApp
                      </a>
                      <CopyButton url={item.url} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section>
          <h2 className="ov-serif text-2xl">{isPrime ? 'Atualizações do Prime' : 'Atualizações da obra'}</h2>
          <ol className="mt-5 space-y-4 border-l border-[color:var(--ov-line)] pl-5">
            {updates.map((item) => (
              <li key={`${item.date}-${item.title}`} className="relative">
                <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full bg-[color:var(--ov-gold)]" aria-hidden="true" />
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[color:var(--ov-gold)]">{formatDate(item.date)}</p>
                <p className="mt-1 font-semibold">{item.title}</p>
                <p className="mt-1 text-sm text-[color:var(--ov-muted)]">{item.text}</p>
                {item.url ? (
                  <button type="button" onClick={() => openLink(item.url!, item.title)} className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--ov-gold)]">
                    {isPrime ? 'Abrir pasta' : 'Ver fotos'}
                  </button>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
