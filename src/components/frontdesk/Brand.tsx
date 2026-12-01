import React from "react";
import { Building2 } from "lucide-react";

type Props = { subtitle?: string; onClick?: () => void };

const Brand: React.FC<Props> = ({ subtitle = "Front desk", onClick }) => {
  const inner = (
    <div className="flex min-w-0 items-center gap-2.5 text-left">
      <Building2 className="h-[22px] w-[22px] shrink-0 text-[#c9a24b]" strokeWidth={1.7} />
      <div className="min-w-0 leading-tight">
        <div className="whitespace-nowrap text-base font-semibold text-white sm:text-lg">Skylight Suites</div>
        <div className="whitespace-nowrap text-[11px] uppercase tracking-[0.12em] text-[#c9a24b] sm:text-xs">{subtitle}</div>
      </div>
    </div>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="min-w-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c9a24b]">
        {inner}
      </button>
    );
  }
  return inner;
};

export default Brand;
