import type { EchoAttribute } from '../types/echo';

interface AttributeIconProps {
  attribute: EchoAttribute;
  className?: string;
}

const ATTRIBUTE_ICON_SRC: Record<EchoAttribute, string> = {
  Glacio: '/images/attributes/glacio.png',
  Fusion: '/images/attributes/fusion.png',
  Electro: '/images/attributes/electro.png',
  Aero: '/images/attributes/aero.png',
  Spectro: '/images/attributes/spectro.png',
  Havoc: '/images/attributes/havoc.png',
  Physical: '/images/attributes/physical.png',
};

export function AttributeIcon({ attribute, className }: AttributeIconProps) {
  return (
    <img
      src={ATTRIBUTE_ICON_SRC[attribute]}
      alt=""
      width={20}
      height={20}
      loading="lazy"
      className={className}
    />
  );
}
