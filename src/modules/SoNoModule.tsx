import { ModuleFrame } from './ModuleFrame';
import type { ModuleContext } from './types';

export const SO_NO_URL = `${import.meta.env.BASE_URL}assets/aistudio/so-no_12ed6dff.html`;

interface SoNoModuleProps extends ModuleContext {
  reloadKey: number;
}

export function SoNoModule({ theme, isActive, reloadKey, onDataChange }: SoNoModuleProps) {
  return (
    <ModuleFrame
      src={SO_NO_URL}
      title="Sổ nợ đặt hộ"
      theme={theme}
      isActive={isActive}
      reloadKey={reloadKey}
      variant="so-no"
      onDataChange={onDataChange}
    />
  );
}
