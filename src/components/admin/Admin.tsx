import { useState } from 'react';
import { Settings } from 'lucide-react';
import {
  ALL_SECTIONS_CLOSED,
  type AdminProps,
  type AdminSectionKey,
} from './adminUtils';
import DepartmentsSection from './DepartmentsSection';
import NormsSection from './NormsSection';
import ParamsSection from './ParamsSection';
import ServiceOptionsSection from './ServiceOptionsSection';
import ServicesSection from './ServicesSection';
import UsersSection from './UsersSection';
import VoidReasonsSection from './VoidReasonsSection';

export default function Admin({
  settings,
  currentUserId,
  services,
  norms,
  voidReasons,
  onChanged,
}: AdminProps) {
  const [openSections, setOpenSections] = useState<
    Record<AdminSectionKey, boolean>
  >(ALL_SECTIONS_CLOSED);

  const anySectionOpen = Object.values(openSections).some(Boolean);

  function toggleSection(key: AdminSectionKey) {
    setOpenSections((current) => ({
      ...current,
      [key]: !current[key],
    }));
  }

  function toggleAllSections() {
    const nextValue = !anySectionOpen;
    setOpenSections({
      params: nextValue,
      services: nextValue,
      options: nextValue,
      norms: nextValue,
      departments: nextValue,
      voidReasons: nextValue,
      users: nextValue,
    });
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-mcqc-dark">
            <Settings className="h-6 w-6" />
            Administración
          </h1>

          <p className="text-sm text-slate-500">
            Configura parámetros, catálogo, usuarios y opciones del sistema.
          </p>
        </div>

        <button
          type="button"
          onClick={toggleAllSections}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          {anySectionOpen ? 'Contraer todo' : 'Expandir todo'}
        </button>
      </header>

      <ParamsSection
        settings={settings}
        open={openSections.params}
        onToggle={() => toggleSection('params')}
        onChanged={onChanged}
      />

      <ServicesSection
        services={services}
        open={openSections.services}
        onToggle={() => toggleSection('services')}
        onChanged={onChanged}
      />

      <ServiceOptionsSection
        services={services}
        open={openSections.options}
        onToggle={() => toggleSection('options')}
        onChanged={onChanged}
      />

      <NormsSection
        norms={norms}
        open={openSections.norms}
        onToggle={() => toggleSection('norms')}
        onChanged={onChanged}
      />

      <DepartmentsSection
        open={openSections.departments}
        onToggle={() => toggleSection('departments')}
      />

      <VoidReasonsSection
        voidReasons={voidReasons}
        open={openSections.voidReasons}
        onToggle={() => toggleSection('voidReasons')}
        onChanged={onChanged}
      />

      <UsersSection
        currentUserId={currentUserId}
        open={openSections.users}
        onToggle={() => toggleSection('users')}
        onChanged={onChanged}
      />
    </div>
  );
}
