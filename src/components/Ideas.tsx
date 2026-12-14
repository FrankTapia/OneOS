import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { fmtDateTime } from '../lib/format';
import { useEscape } from '../lib/useEscape';
import { Plus, Lightbulb, Check, X, RotateCcw, ChevronLeft, ChevronRight, Map as MapIcon } from 'lucide-react';

// Las claves deben coincidir con las restricciones de la tabla ideas.
type Kind = 'mejora' | 'error' | 'funcion';
type Frequency = 'diaria' | 'semanal' | 'ocasional';
type IdeaStatus = 'borrador' | 'aprobada' | 'rechazada';
type RoadmapStatus = 'planificada' | 'en_desarrollo' | 'hecha';

interface Idea {
  id: string;
  title: string;
  problem: string;
  proposal: string;
  module: string;
  kind: Kind;
  frequency: Frequency | null;
  status: IdeaStatus;
  roadmap_status: RoadmapStatus | null;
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
  ofertas: 'Ofertas',
  operaciones: 'Operaciones',
  certificados: 'Certificados',
  facturacion: 'Facturación',
  administracion: 'Administración',
  general: 'General',
};

const KIND_LABELS: Record<Kind, string> = { mejora: 'Mejora', error: 'Error', funcion: 'Función nueva' };
const KIND_STYLES: Record<Kind, string> = {
  mejora: 'bg-sky-50 text-sky-700',
  error: 'bg-rose-50 text-rose-700',
  funcion: 'bg-violet-50 text-violet-700',
};

const FREQUENCY_LABELS: Record<Frequency, string> = {
  diaria: 'Todos los días',
  semanal: 'Cada semana',
  ocasional: 'De vez en cuando',
};

const STATUS_LABELS: Record<IdeaStatus, string> = {
  borrador: 'Por revisar',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
};
const STATUS_STYLES: Record<IdeaStatus, string> = {
  borrador: 'bg-amber-50 text-amber-700',
  aprobada: 'bg-emerald-50 text-emerald-700',
  rechazada: 'bg-slate-100 text-slate-600',
};

const ROADMAP_STEPS: RoadmapStatus[] = ['planificada', 'en_desarrollo', 'hecha'];
const ROADMAP_LABELS: Record<RoadmapStatus, string> = {
  planificada: 'Planificada',
  en_desarrollo: 'En desarrollo',
  hecha: 'Hecha',
};
const ROADMAP_HEAD: Record<RoadmapStatus, string> = {
  planificada: 'border-sky-300',
  en_desarrollo: 'border-amber-300',
  hecha: 'border-emerald-300',
};

function IdeaTags({ idea }: { idea: Idea }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className={`px-2 py-0.5 rounded-full ${KIND_STYLES[idea.kind]}`}>{KIND_LABELS[idea.kind]}</span>
      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{MODULE_LABELS[idea.module] || idea.module}</span>
      {idea.frequency && (
        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{FREQUENCY_LABELS[idea.frequency]}</span>
      )}
    </div>
  );
}

interface IdeasProps {
  isAdmin: boolean;
  userId: string;
}

export default function Ideas({ isAdmin, userId }: IdeasProps) {
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<'ideas' | 'roadmap'>('ideas');

  const [statusFilter, setStatusFilter] = useState<'todas' | IdeaStatus>('todas');
  const [moduleFilter, setModuleFilter] = useState('todos');
  const [onlyMine, setOnlyMine] = useState(false);

  // Formulario de nueva idea
  const [formOpen, setFormOpen] = useState(false);
  const [fTitle, setFTitle] = useState('');
  const [fModule, setFModule] = useState('general');
  const [fKind, setFKind] = useState<Kind>('mejora');
  const [fFrequency, setFFrequency] = useState<'' | Frequency>('');
  const [fProblem, setFProblem] = useState('');
  const [fProposal, setFProposal] = useState('');
  const [saving, setSaving] = useState(false);

  // Rechazo (exige motivo)
  const [rejecting, setRejecting] = useState<Idea | null>(null);
  const [reason, setReason] = useState('');

  async function loadIdeas() {
    const { data, error } = await supabase.from('ideas').select('*').order('created_at', { ascending: false });
    if (error) setErrorMsg(error.message);
    else setIdeas((data || []) as Idea[]);
    setLoading(false);
  }

  useEffect(() => {
    loadIdeas();
  }, []);

  useEscape(formOpen || rejecting !== null, () => {
    if (rejecting) setRejecting(null);
    else setFormOpen(false);
  });

  function openForm() {
    setErrorMsg(null);
    setFTitle('');
    setFModule('general');
    setFKind('mejora');
    setFFrequency('');
    setFProblem('');
    setFProposal('');
    setFormOpen(true);
  }

  async function saveIdea(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    // author_id y author_email los pone la base de datos con el usuario que inició sesión.
    const { error } = await supabase.from('ideas').insert({
      title: fTitle.trim(),
      module: fModule,
      kind: fKind,
      frequency: fFrequency || null,
      problem: fProblem.trim(),
      proposal: fProposal.trim(),
    });
    setSaving(false);
    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setFormOpen(false);
    await loadIdeas();
  }

  // Cambios del administrador. Las reglas (rechazo con motivo, roadmap solo si está aprobada) las verifica la base de datos.
  async function updateIdea(id: string, changes: Partial<Idea>) {
    setErrorMsg(null);
    const { data, error } = await supabase.from('ideas').update(changes).eq('id', id).select('id');
    if (error) {
      setErrorMsg(error.message);
      return false;
    }
    if (!data || data.length === 0) {
      setErrorMsg('No se pudo guardar el cambio: solo los administradores pueden revisar ideas.');
      return false;
    }
    await loadIdeas();
    return true;
  }

  const approve = (idea: Idea) =>
    updateIdea(idea.id, { status: 'aprobada', roadmap_status: 'planificada', rejection_reason: null });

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

  function moveRoadmap(idea: Idea, dir: -1 | 1) {
    if (!idea.roadmap_status) return;
    const next = ROADMAP_STEPS[ROADMAP_STEPS.indexOf(idea.roadmap_status) + dir];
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
          <Lightbulb className="w-6 h-6 text-amber-500" /> Ideas y roadmap
        </h1>
        <button
          onClick={openForm}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark self-start"
        >
          <Plus className="w-4 h-4" /> Proponer idea
        </button>
      </div>

      {errorMsg && !formOpen && !rejecting && (
        <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg flex justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="underline text-xs">Cerrar</button>
        </div>
      )}

      <div className="flex gap-2 border-b">
        {([
          ['ideas', 'Ideas', Lightbulb],
          ['roadmap', 'Roadmap', MapIcon],
        ] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 -mb-px ${
              tab === id ? 'border-mcqc-petrol text-mcqc-petrol' : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
            {id === 'ideas' && isAdmin && pending > 0 && (
              <span className="ml-1 px-1.5 py-0.5 text-[11px] rounded-full bg-amber-100 text-amber-800">{pending}</span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="p-8 text-center text-sm text-slate-500">Cargando ideas...</p>
      ) : tab === 'ideas' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'todas' | IdeaStatus)}
              className="px-3 py-2 border rounded-lg bg-white"
            >
              <option value="todas">Todos los estados</option>
              {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
              <option value="todos">Todos los módulos</option>
              {Object.entries(MODULE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <label className="inline-flex items-center gap-2 px-2">
              <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Solo las mías
            </label>
          </div>

          <div className="space-y-3">
            {filtered.map((idea) => (
              <div key={idea.id} className="bg-white p-4 rounded-xl border shadow-sm space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1.5 min-w-0">
                    <h3 className="font-semibold text-mcqc-dark">{idea.title}</h3>
                    <IdeaTags idea={idea} />
                  </div>
                  <div className="flex items-center gap-2">
                    {idea.roadmap_status && (
                      <span className="px-2.5 py-0.5 text-xs rounded-full bg-teal-50 text-teal-700">
                        {ROADMAP_LABELS[idea.roadmap_status]}
                      </span>
                    )}
                    <span className={`px-2.5 py-0.5 text-xs rounded-full ${STATUS_STYLES[idea.status]}`}>
                      {STATUS_LABELS[idea.status]}
                    </span>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Problema</p>
                    <p className="text-slate-700 whitespace-pre-wrap">{idea.problem}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Propuesta</p>
                    <p className="text-slate-700 whitespace-pre-wrap">{idea.proposal}</p>
                  </div>
                </div>

                {idea.status === 'rechazada' && idea.rejection_reason && (
                  <p className="text-sm p-3 bg-slate-50 border rounded-lg text-slate-700">
                    <span className="font-semibold">Motivo del rechazo:</span> {idea.rejection_reason}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-500">
                    {idea.author_email} • {fmtDateTime(idea.created_at)}
                  </p>
                  {isAdmin && (
                    <div className="flex gap-2">
                      {idea.status === 'borrador' ? (
                        <>
                          <button
                            onClick={() => approve(idea)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
                          >
                            <Check className="w-3.5 h-3.5" /> Aprobar
                          </button>
                          <button
                            onClick={() => { setErrorMsg(null); setReason(''); setRejecting(idea); }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-white border rounded-lg hover:bg-slate-50"
                          >
                            <X className="w-3.5 h-3.5" /> Rechazar
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => reopen(idea)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-white border rounded-lg hover:bg-slate-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Volver a revisar
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {filtered.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500 bg-white rounded-xl border">
                {ideas.length === 0 ? 'Aún no hay ideas. Sé el primero en proponer una.' : 'Ninguna idea coincide con los filtros.'}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {ROADMAP_STEPS.map((step) => {
            const items = ideas.filter((i) => i.status === 'aprobada' && i.roadmap_status === step);
            return (
              <div key={step} className="space-y-3">
                <div className={`flex items-center justify-between pb-2 border-b-2 ${ROADMAP_HEAD[step]}`}>
                  <h3 className="text-sm font-bold text-mcqc-dark">{ROADMAP_LABELS[step]}</h3>
                  <span className="text-xs text-slate-500">{items.length}</span>
                </div>
                {items.map((idea) => (
                  <div key={idea.id} className="bg-white p-3 rounded-xl border shadow-sm space-y-2">
                    <p className="text-sm font-semibold text-mcqc-dark">{idea.title}</p>
                    <IdeaTags idea={idea} />
                    <p className="text-xs text-slate-600 line-clamp-3">{idea.proposal}</p>
                    {isAdmin && (
                      <div className="flex justify-between pt-1">
                        <button
                          disabled={step === 'planificada'}
                          onClick={() => moveRoadmap(idea, -1)}
                          title="Mover a la etapa anterior"
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          disabled={step === 'hecha'}
                          onClick={() => moveRoadmap(idea, 1)}
                          title="Mover a la etapa siguiente"
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                {items.length === 0 && (
                  <p className="text-xs text-slate-400 text-center bg-white p-4 rounded-xl border border-dashed">Nada por aquí</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={saveIdea} className="bg-white w-full max-w-lg rounded-xl p-6 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-mcqc-dark">Proponer idea</h3>
            <p className="text-xs text-slate-500">Un administrador la revisará. Si se aprueba, pasa al roadmap.</p>

            {errorMsg && (
              <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{errorMsg}</div>
            )}

            <input required maxLength={120} placeholder="Título corto *" value={fTitle} onChange={(e) => setFTitle(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <div className="grid grid-cols-2 gap-2">
              <select value={fModule} onChange={(e) => setFModule(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                {Object.entries(MODULE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <select value={fKind} onChange={(e) => setFKind(e.target.value as Kind)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                {Object.entries(KIND_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <select value={fFrequency} onChange={(e) => setFFrequency(e.target.value as '' | Frequency)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
              <option value="">¿Con qué frecuencia te pasa? (opcional)</option>
              {Object.entries(FREQUENCY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <textarea required rows={3} placeholder="¿Qué problema o dificultad hay hoy? *" value={fProblem} onChange={(e) => setFProblem(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <textarea required rows={3} placeholder="¿Cómo te gustaría que funcionara? *" value={fProposal} onChange={(e) => setFProposal(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
              <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
                {saving ? 'Guardando...' : 'Enviar idea'}
              </button>
            </div>
          </form>
        </div>
      )}

      {rejecting && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={confirmReject} className="bg-white w-full max-w-md rounded-xl p-6 space-y-3 shadow-xl">
            <h3 className="text-lg font-bold text-mcqc-dark">Rechazar idea</h3>
            <p className="text-sm text-slate-600">«{rejecting.title}»</p>

            {errorMsg && (
              <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{errorMsg}</div>
            )}

            <textarea required rows={3} placeholder="Motivo del rechazo * (lo verá quien la propuso)" value={reason} onChange={(e) => setReason(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRejecting(null)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
              <button type="submit" disabled={reason.trim().length === 0} className="px-4 py-2 text-sm bg-rose-600 text-white rounded-lg disabled:opacity-50">Rechazar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}