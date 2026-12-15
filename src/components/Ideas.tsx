import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { fmtDateTime } from '../lib/format';
import Modal from './Modal';
import { Plus, Lightbulb, Check, X, RotateCcw, ChevronLeft, ChevronRight, ListChecks, Pencil } from 'lucide-react';

type Kind = 'mejora' | 'error' | 'funcion';
type Frequency = 'diaria' | 'semanal' | 'ocasional';
type IdeaStatus = 'borrador' | 'aprobada' | 'rechazada';
type TrackingStatus = 'por_iniciar' | 'en_progreso' | 'implementada';

interface Idea {
  id: string;
  title: string;
  problem: string;
  proposal: string;
  module: string;
  kind: Kind;
  frequency: Frequency | null;
  status: IdeaStatus;
  roadmap_status: TrackingStatus | null;
  rejection_reason: string | null;
  author_id: string | null;
  author_email: string;
  created_at: string;
  reviewed_at: string | null;
}

const MODULE_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  clientes: 'Clientes',
  contactos: 'Contactos',
  prospectos: 'Prospectos',
  ofertas: 'Ofertas',
  operaciones: 'Proyectos',
  certificados: 'Certificados',
  facturacion: 'Facturación',
  improve: 'Improve',
  administracion: 'Administración',
  general: 'General',
};

const KIND_LABELS: Record<Kind, string> = { mejora: 'Mejora', error: 'Error', funcion: 'Función nueva' };
const STATUS_LABELS: Record<IdeaStatus, string> = { borrador: 'Por revisar', aprobada: 'Aprobada', rechazada: 'Rechazada' };
const STATUS_COLOR: Record<IdeaStatus, string> = {
  borrador: 'text-amber-700',
  aprobada: 'text-emerald-700',
  rechazada: 'text-slate-400',
};

const TRACKING_STEPS: TrackingStatus[] = ['por_iniciar', 'en_progreso', 'implementada'];
const TRACKING_LABELS: Record<TrackingStatus, string> = {
  por_iniciar: 'Por iniciar',
  en_progreso: 'En progreso',
  implementada: 'Implementada',
};
const TRACKING_HEAD: Record<TrackingStatus, string> = {
  por_iniciar: 'border-sky-300',
  en_progreso: 'border-amber-300',
  implementada: 'border-emerald-300',
};

function normalizeTracking(val: string | null): TrackingStatus | null {
  if (!val) return null;
  if (val === 'planificada') return 'por_iniciar';
  if (val === 'en_desarrollo') return 'en_progreso';
  if (val === 'hecha') return 'implementada';
  if (val === 'por_iniciar' || val === 'en_progreso' || val === 'implementada') return val;
  return 'por_iniciar';
}

interface IdeasProps {
  isAdmin: boolean;
  userId: string;
  openNewToken?: number;
}

export default function Ideas({ isAdmin, userId, openNewToken }: IdeasProps) {
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<'ideas' | 'seguimiento'>('ideas');
  const [statusFilter, setStatusFilter] = useState<'todas' | IdeaStatus>('todas');
  const [moduleFilter, setModuleFilter] = useState('todos');
  const [onlyMine, setOnlyMine] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingIdea, setEditingIdea] = useState<Idea | null>(null);
  const [fTitle, setFTitle] = useState('');
  const [fModule, setFModule] = useState('general');
  const [fKind, setFKind] = useState<Kind>('mejora');
  const [fProblem, setFProblem] = useState('');
  const [fProposal, setFProposal] = useState('');
  const [saving, setSaving] = useState(false);

  const [rejecting, setRejecting] = useState<Idea | null>(null);
  const [reason, setReason] = useState('');

  async function loadIdeas() {
    const { data, error } = await supabase.from('ideas').select('*').order('created_at', { ascending: false });
    if (error) setErrorMsg(error.message);
    else {
      setIdeas(
        ((data || []) as any[]).map((row) => ({
          ...row,
          roadmap_status: normalizeTracking(row.roadmap_status),
        })) as Idea[]
      );
    }
    setLoading(false);
  }

  useEffect(() => {
    loadIdeas();
  }, []);

  useEffect(() => {
    if (openNewToken) openForm();
  }, [openNewToken]);

  function openForm(idea?: Idea) {
    setErrorMsg(null);
    setEditingIdea(idea || null);
    setFTitle(idea?.title || '');
    setFModule(idea?.module || 'general');
    setFKind(idea?.kind || 'mejora');
    setFProblem(idea?.problem || '');
    setFProposal(idea?.proposal || '');
    setFormOpen(true);
  }

  const canEditIdea = (idea: Idea) => isAdmin || (idea.author_id === userId && idea.status === 'borrador');

  async function saveIdea(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const payload = {
      title: fTitle.trim(),
      module: fModule,
      kind: fKind,
      problem: fProblem.trim(),
      proposal: fProposal.trim(),
    };
    setSaving(true);
    if (editingIdea) {
      const { data, error } = await supabase
        .from('ideas')
        .update(payload)
        .eq('id', editingIdea.id)
        .select('id');
      setSaving(false);
      if (error) return setErrorMsg(error.message);
      if (!data || data.length === 0) {
        return setErrorMsg('No tienes permiso para editar esta idea.');
      }
    } else {
      const { error } = await supabase.from('ideas').insert(payload);
      setSaving(false);
      if (error) return setErrorMsg(error.message);
    }
    setFormOpen(false);
    setEditingIdea(null);
    await loadIdeas();
  }

  async function updateIdea(id: string, changes: Partial<Idea>) {
    setErrorMsg(null);
    const { data, error } = await supabase.from('ideas').update(changes).eq('id', id).select('id');
    if (error) {
      setErrorMsg(error.message);
      return false;
    }
    if (!data || data.length === 0) {
      setErrorMsg('Solo los administradores pueden revisar ideas.');
      return false;
    }
    await loadIdeas();
    return true;
  }

  const approve = (idea: Idea) =>
    updateIdea(idea.id, { status: 'aprobada', roadmap_status: 'por_iniciar', rejection_reason: null });
  const reopen = (idea: Idea) =>
    updateIdea(idea.id, { status: 'borrador', roadmap_status: null, rejection_reason: null });

  async function confirmReject(e: FormEvent) {
    e.preventDefault();
    if (!rejecting) return;
    const ok = await updateIdea(rejecting.id, {
      status: 'rechazada',
      roadmap_status: null,
      rejection_reason: reason.trim(),
    });
    if (ok) {
      setRejecting(null);
      setReason('');
    }
  }

  function moveTracking(idea: Idea, dir: -1 | 1) {
    if (!idea.roadmap_status) return;
    const next = TRACKING_STEPS[TRACKING_STEPS.indexOf(idea.roadmap_status) + dir];
    if (next) updateIdea(idea.id, { roadmap_status: next });
  }

  const pending = ideas.filter((i) => i.status === 'borrador').length;
  const filtered = useMemo(
    () =>
      ideas.filter(
        (i) =>
          (statusFilter === 'todas' || i.status === statusFilter) &&
          (moduleFilter === 'todos' || i.module === moduleFilter) &&
          (!onlyMine || i.author_id === userId)
      ),
    [ideas, statusFilter, moduleFilter, onlyMine, userId]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-mcqc-dark flex items-center gap-2">
          <Lightbulb className="w-6 h-6 text-amber-500" /> Ideas y seguimiento
        </h1>
        <button
          type="button"
          onClick={() => openForm()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark self-start whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Proponer idea
        </button>
      </div>

      {errorMsg && !formOpen && !rejecting && (
        <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg flex justify-between">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="underline text-xs">Cerrar</button>
        </div>
      )}

      <div className="flex gap-2 border-b border-slate-200">
        {([
          ['ideas', 'Ideas', Lightbulb],
          ['seguimiento', 'Seguimiento', ListChecks],
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 -mb-px ${
              tab === id ? 'border-mcqc-petrol text-mcqc-petrol' : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
            {id === 'ideas' && isAdmin && pending > 0 && (
              <span className="text-xs font-mono text-amber-700">({pending})</span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="p-8 text-center text-sm text-slate-500">Cargando ideas...</p>
      ) : tab === 'ideas' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'todas' | IdeaStatus)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="todas">Todos los estados</option>
              {(Object.keys(STATUS_LABELS) as IdeaStatus[]).map((k) => <option key={k} value={k}>{STATUS_LABELS[k]}</option>)}
            </select>
            <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="todos">Todos los módulos</option>
              {Object.entries(MODULE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <label className="inline-flex items-center gap-1.5 text-slate-600 px-2">
              <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Solo las mías
            </label>
          </div>

          <div className="space-y-3">
            {filtered.map((idea) => (
              <div key={idea.id} className="bg-white p-4 rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-mcqc-dark">{idea.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      <span>{KIND_LABELS[idea.kind]}</span>
                      <span> · {MODULE_LABELS[idea.module] || idea.module}</span>
                      <span> · </span>
                      <span className={`font-semibold ${STATUS_COLOR[idea.status]}`}>{STATUS_LABELS[idea.status]}</span>
                      {idea.status === 'aprobada' && idea.roadmap_status && (
                        <span> · {TRACKING_LABELS[idea.roadmap_status]}</span>
                      )}
                    </p>
                  </div>
                  {canEditIdea(idea) && (
                    <button
                      type="button"
                      onClick={() => openForm(idea)}
                      className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg shrink-0"
                      title="Editar idea"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-slate-600">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">Problema</p>
                    <p className="mt-0.5">{idea.problem}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-500">Propuesta</p>
                    <p className="mt-0.5">{idea.proposal}</p>
                  </div>
                </div>
                {idea.status === 'rechazada' && idea.rejection_reason && (
                  <p className="text-sm p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-700">
                    <span className="font-semibold">Motivo:</span> {idea.rejection_reason}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                  <p className="text-xs text-slate-500">{idea.author_email} · {fmtDateTime(idea.created_at)}</p>
                  {isAdmin && (
                    <div className="flex gap-2">
                      {idea.status === 'borrador' ? (
                        <>
                          <button type="button" onClick={() => approve(idea)} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-emerald-600 text-white rounded-lg hover:bg-emerald-700">
                            <Check className="w-3.5 h-3.5" /> Aprobar
                          </button>
                          <button type="button" onClick={() => { setErrorMsg(null); setReason(''); setRejecting(idea); }} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg hover:bg-slate-50">
                            <X className="w-3.5 h-3.5" /> Rechazar
                          </button>
                        </>
                      ) : (
                        <button type="button" onClick={() => reopen(idea)} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg hover:bg-slate-50">
                          <RotateCcw className="w-3.5 h-3.5" /> Volver a revisar
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {filtered.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200">
                No hay ideas con esos filtros.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {TRACKING_STEPS.map((step) => {
            const items = ideas.filter((i) => i.status === 'aprobada' && i.roadmap_status === step);
            return (
              <div key={step} className="space-y-3">
                <div className={`flex items-center justify-between pb-2 border-b-2 ${TRACKING_HEAD[step]}`}>
                  <h3 className="text-sm font-bold text-mcqc-dark">{TRACKING_LABELS[step]}</h3>
                  <span className="text-xs font-mono text-slate-500">{items.length}</span>
                </div>
                {items.map((idea) => (
                  <div key={idea.id} className="bg-white p-3 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-mcqc-dark">{idea.title}</p>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => openForm(idea)}
                          className="p-1 text-slate-400 hover:text-mcqc-dark hover:bg-slate-100 rounded shrink-0"
                          title="Editar idea"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">{KIND_LABELS[idea.kind]} · {MODULE_LABELS[idea.module] || idea.module}</p>
                    <p className="text-xs text-slate-600 line-clamp-3">{idea.proposal}</p>
                    {isAdmin && (
                      <div className="flex justify-between pt-1">
                        <button type="button" disabled={step === 'por_iniciar'} onClick={() => moveTracking(idea, -1)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30">
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button type="button" disabled={step === 'implementada'} onClick={() => moveTracking(idea, 1)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30">
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {items.length === 0 && (
                  <p className="text-xs text-slate-400 text-center bg-white p-4 rounded-xl border border-dashed border-slate-200">Nada por aquí</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editingIdea ? 'Editar idea' : 'Proponer idea'} maxWidth="lg">
        <form onSubmit={saveIdea} className="space-y-3">
          {errorMsg && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{errorMsg}</div>}
          <input required maxLength={120} placeholder="Título corto *" value={fTitle} onChange={(e) => setFTitle(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          <div className="grid grid-cols-2 gap-2">
            <select value={fModule} onChange={(e) => setFModule(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              {Object.entries(MODULE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select value={fKind} onChange={(e) => setFKind(e.target.value as Kind)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
              {Object.entries(KIND_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <textarea required rows={3} placeholder="¿Qué problema hay hoy? *" value={fProblem} onChange={(e) => setFProblem(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          <textarea required rows={3} placeholder="¿Cómo te gustaría que funcionara? *" value={fProposal} onChange={(e) => setFProposal(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
              {saving ? 'Guardando...' : editingIdea ? 'Guardar cambios' : 'Enviar idea'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={rejecting !== null} onClose={() => setRejecting(null)} title="Rechazar idea">
        <form onSubmit={confirmReject} className="space-y-3">
          {rejecting && <p className="text-sm text-slate-600">«{rejecting.title}»</p>}
          <textarea required rows={3} placeholder="Motivo del rechazo *" value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRejecting(null)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
            <button type="submit" disabled={reason.trim().length === 0} className="px-4 py-2 text-sm font-medium bg-rose-600 text-white rounded-lg disabled:opacity-50">Rechazar</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
