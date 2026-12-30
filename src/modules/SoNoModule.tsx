import { ModuleFrame } from './ModuleFrame';
import type { ModuleContext } from './types';

export const SO_NO_URL = `${import.meta.env.BASE_URL}assets/aistudio/so-no_12ed6dff.html`;

interface SoNoModuleProps extends ModuleContext {
  reloadKey: number;
  qrImage?: string;
  onStorageWrite?: (key: string, value: string) => void;
  onQrUpload?: (file: File) => Promise<{ sizeKb: number } | void>;
  onQrDelete?: () => Promise<void>;
  onQrCopy?: () => Promise<{ ok: boolean; error?: string }>;
}

export function SoNoModule({
  theme,
  isActive,
  reloadKey,
  qrImage,
  onDataChange,
  onStorageWrite,
  onQrUpload,
  onQrDelete,
  onQrCopy,
}: SoNoModuleProps) {
  return (
    <ModuleFrame
      src={SO_NO_URL}
      title="Sổ nợ"
      theme={theme}
      isActive={isActive}
      reloadKey={reloadKey}
      variant="so-no"
      qrImage={qrImage}
      onDataChange={onDataChange}
      onStorageWrite={onStorageWrite}
      onQrUpload={onQrUpload}
      onQrDelete={onQrDelete}
      onQrCopy={onQrCopy}
    />
  );
}
