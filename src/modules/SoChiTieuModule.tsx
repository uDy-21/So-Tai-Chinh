import { ModuleFrame } from './ModuleFrame';
import type { ModuleContext } from './types';

export const CHI_TIEU_URL = `${import.meta.env.BASE_URL}assets/aistudio/so-chi-tieu_6805a377.html`;

interface SoChiTieuModuleProps extends ModuleContext {
  reloadKey: number;
  onSyTextChange?: (text: string, cls: string) => void;
}

export function SoChiTieuModule({
  theme,
  isActive,
  reloadKey,
  onDataChange,
  onSyTextChange,
}: SoChiTieuModuleProps) {
  return (
    <ModuleFrame
      src={CHI_TIEU_URL}
      title="Sổ chi tiêu"
      theme={theme}
      isActive={isActive}
      reloadKey={reloadKey}
      variant="chi-tieu"
      onDataChange={onDataChange}
      onSyTextChange={onSyTextChange}
    />
  );
}
