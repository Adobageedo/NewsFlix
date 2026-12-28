import type { Dossier } from "../../../supabase/functions/_shared/domain";
/** A topic illustration chosen from a fixed set of reusable SVG artworks. */
export function Illustration({ kind }: { kind: Dossier["illustration"] }) {
  const Artwork = artworks[kind];
  return (
    <svg
      className={`illustration ${kind}`}
      viewBox="0 0 640 240"
      role="img"
      aria-label={
        {
          housing: "Illustration de logements en ville",
          water: "Illustration d’eau et de produits du quotidien",
          clothes: "Illustration de vêtements",
          care: "Illustration de mains et d’une fleur",
        }[kind]
      }
    >
      <circle cx="510" cy="75" r="53" fill="#f1ca76" />
      <Artwork />
      <path d="M40 225h560" stroke="#263c3a" strokeWidth="2" />
    </svg>
  );
}

function HousingArtwork() {
  return (
    <g stroke="#263c3a" strokeWidth="3">
      <path
        d="M65 220V96l102-62 102 62v124M276 220V67h127v153M426 220V114h131v106"
        fill="#c0d1bf"
      />
      <path d="M53 98l114-72 114 72M268 65h142" fill="none" />
      {[103, 161, 311, 365, 454, 510].map((x) => (
        <g key={x}>
          <path
            d={`M${x} 125h23v32h-23z M${x} 175h23v32h-23z`}
            fill="#f8f2de"
          />
        </g>
      ))}
      <path d="M166 220v-42h40v42" fill="#b67555" />
    </g>
  );
}

function WaterArtwork() {
  return (
    <g stroke="#263c3a" strokeWidth="3">
      <path d="M100 217v-92q0-30 30-30h42q30 0 30 30v92z" fill="#88b9c9" />
      <path d="M122 95V65h55v30M288 213l-20-128h110l-20 128z" fill="#eef1dc" />
      <path d="M283 135h80l-12 68h-55z" fill="#88b9c9" />
      <path d="M454 212v-90q-24-25 16-70 40 45 16 70v90" fill="#b7ccae" />
      <path d="M90 219h450" />
    </g>
  );
}

function ClothesArtwork() {
  return (
    <g stroke="#263c3a" strokeWidth="3">
      <path
        d="M100 100l75-54q35 30 70 0l76 54-41 53-30-20v92H170v-92l-30 20z"
        fill="#c67d60"
      />
      <path d="M377 57h103l29 166h-62l-16-98-18 98h-63z" fill="#b7c8bb" />
      <path d="M375 80h110M210 78v145" fill="none" />
    </g>
  );
}

function CareArtwork() {
  return (
    <g stroke="#263c3a" strokeWidth="3">
      <path
        d="M90 185q70-90 150-10l70 15 85-65q35-25 43 7l-91 82H172z"
        fill="#ca9d82"
      />
      <path
        d="M322 184V78M321 123q-60-65-84-30 25 46 84 30M321 150q73-62 89-22-35 42-89 22"
        fill="#a8bea5"
      />
      <g fill="#f3d37e">
        <circle cx="320" cy="62" r="26" />
        <circle cx="293" cy="76" r="23" />
        <circle cx="347" cy="76" r="23" />
      </g>
      <circle cx="320" cy="79" r="13" fill="#b97958" />
    </g>
  );
}

const artworks = {
  housing: HousingArtwork,
  water: WaterArtwork,
  clothes: ClothesArtwork,
  care: CareArtwork,
};
