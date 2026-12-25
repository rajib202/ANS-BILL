import type { LucideIcon } from 'lucide-react';
import {
  Award,
  Car,
  Cctv,
  CheckCircle2,
  Code2,
  Fish,
  Globe,
  Heart,
  Layers,
  Lightbulb,
  Monitor,
  Network,
  Package,
  Palette,
  Printer,
  ShieldCheck,
  Sparkles,
  Waves,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';

/**
 * Matches visiting card service labels (firm defaults or custom edited entries)
 * to crisp vector icons for Front Only & Back service grids.
 */
export function getServiceIcon(label: string): LucideIcon {
  const s = String(label || '').toLowerCase();

  // Telecom, IT & Electrical (Assam Net Solutions / Prokrit Solutions)
  if (/\b(electri|wiring|power|inverter|solar|switchgear)\b/.test(s)) return Zap;
  if (/\b(cctv|camera|dvr|nvr|surveillance|biometric)\b/.test(s)) return Cctv;
  if (/\b(security|alarm|access)\b/.test(s)) return ShieldCheck;
  if (/\b(wi-?fi|wireless|hotspot)\b/.test(s)) return Wifi;
  if (/\b(network|lan|router|fiber|broadband|cabling|switch)\b/.test(s)) return Network;
  if (/\b(web|website|domain|hosting|portal)\b/.test(s)) return Globe;
  if (/\b(software|app|coding|dev|it\s)\b/.test(s)) return Code2;
  if (/\b(computer|laptop|pc|desktop|display)\b/.test(s)) return Monitor;

  // Aquatic & Exotic Pets (Aqua Pets Dibrugarh)
  if (/\b(fish|fishes|betta|goldfish|koi|guppy|cichlid|discus|marine)\b/.test(s)) return Fish;
  if (/\b(aquarium|tank|filter|water|aquascape|pond|planted)\b/.test(s)) return Waves;
  if (/\b(pet|pets|exotic|bird|parrot|rabbit|hamster|dog|cat)\b/.test(s)) return Heart;
  if (/\b(accessor|food|pump|heater|substrate|supply|supplies)\b/.test(s)) return Package;

  // Automotive & Signage (Dibrugarh Car Graphix)
  if (/\b(car|bike|auto|vehicle|wrap|wrapping|ppf|tint|detailing)\b/.test(s)) return Car;
  if (/\b(nameplate|plate|trophy|medal|acrylic|steel|brass|etch)\b/.test(s)) return Award;
  if (/\b(led|neon|glow|signboard|signage|hoarding|board)\b/.test(s)) return Lightbulb;
  if (/\b(graphic|graphics|decal|sticker|vinyl|livery|stripe)\b/.test(s)) return Palette;
  if (/\b(print|flex|banner|offset|card|flexboard)\b/.test(s)) return Printer;

  // General services
  if (/\b(repair|service|servicing|maintenance|amc|support|install)\b/.test(s)) return Wrench;
  if (/\b(custom|design|studio|decor|polish)\b/.test(s)) return Sparkles;
  if (s.trim().length > 0) return Layers;

  return CheckCircle2;
}
