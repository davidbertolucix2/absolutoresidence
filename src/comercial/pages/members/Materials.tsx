import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, FileText, FolderOpen, HardHat, Image, MessageCircle, Video } from 'lucide-react';
import { primaryBtn, secondaryBtn } from '../../chrome';
import {
  DEFAULT_COVERS,
  DRIVE_ROOT,
  driveFolderUrl,
  MATERIAL_FOLDERS,
  MATERIAL_HIGHLIGHTS,
  OBRA_UPDATES,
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

function whatsappHref(title: string, url: string) {
  return `https://wa.me/?text=${encodeURIComponent(`Absoluto Residence · ${title}\n${url}`)}`;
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
  const { folders, live } = useDriveFolders();
  useEffect(() => {
    document.title = 'Material de divulgação — Área do corretor';
  }, []);

  return (
    <div>
      <p className="ov-kicker">Para divulgar</p>
      <h1 className="ov-serif mt-2 text-4xl">Material de divulgação</h1>
      <p className="mt-3 max-w-2xl text-[color:var(--ov-muted)]">
        Imagens, vídeos, plantas, posts e o andamento da obra, direto do Drive da YES Construtora. Tudo que for adicionado lá aparece aqui
        automaticamente.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a href={DRIVE_ROOT} target="_blank" rel="noreferrer" className={`${primaryBtn} inline-flex items-center gap-2`}>
          <FolderOpen size={16} /> Abrir pasta completa no Drive
        </a>
        <a href={whatsappHref('Material de divulgação', DRIVE_ROOT)} target="_blank" rel="noreferrer" className={`${secondaryBtn} inline-flex items-center gap-2`}>
          <MessageCircle size={16} /> Enviar pelo WhatsApp
        </a>
      </div>

      <div className="mt-12 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="ov-serif text-2xl">Pastas</h2>
        {live ? <p className="text-xs text-[color:var(--ov-muted)]">Atualizado automaticamente com o Drive</p> : null}
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {folders.map((item) => (
          <article key={item.id} className="ov-card overflow-hidden">
            <a href={item.url} target="_blank" rel="noreferrer" className="group block">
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
                <p className="mt-2 text-sm text-[color:var(--ov-muted)]">{item.description}</p>
              </div>
            </a>
            <div className="flex items-center justify-between gap-3 px-5 pb-5 pt-4">
              <a href={item.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--ov-gold)]">
                Abrir <ExternalLink size={13} />
              </a>
              <CopyButton url={item.url} />
            </div>
          </article>
        ))}
      </div>

      <div className="mt-12 grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="ov-serif text-2xl">Destaques</h2>
          <ul className="mt-5 space-y-3">
            {MATERIAL_HIGHLIGHTS.map((item) => {
              const Icon = TYPE_ICON[item.type];
              return (
                <li key={item.url} className="ov-card flex items-start gap-4 p-4">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5 text-[color:var(--ov-gold)]">
                    <Icon size={18} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <a href={item.url} target="_blank" rel="noreferrer" className="font-semibold hover:underline">
                      {item.title}
                    </a>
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
          <h2 className="ov-serif text-2xl">Atualizações da obra</h2>
          <ol className="mt-5 space-y-4 border-l border-[color:var(--ov-line)] pl-5">
            {OBRA_UPDATES.map((item) => (
              <li key={`${item.date}-${item.title}`} className="relative">
                <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full bg-[color:var(--ov-gold)]" aria-hidden="true" />
                <p className="text-[10px] font-semibold uppercase tracking-widest text-[color:var(--ov-gold)]">{formatDate(item.date)}</p>
                <p className="mt-1 font-semibold">{item.title}</p>
                <p className="mt-1 text-sm text-[color:var(--ov-muted)]">{item.text}</p>
                {item.url ? (
                  <a href={item.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--ov-gold)]">
                    Ver no Drive <ExternalLink size={13} />
                  </a>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
