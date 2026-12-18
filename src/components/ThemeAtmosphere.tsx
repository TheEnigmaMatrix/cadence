import { memo } from 'react';
import { ThemeEffect, ThemePresetId } from '../types';
import { sanitizeImageDataUrl } from '../utils/security';

interface ThemeAtmosphereProps {
  presetId: ThemePresetId;
  effect: ThemeEffect;
  backgroundImage?: string;
  backgroundBlur?: number;
  backgroundDim?: number;
}

const PARTICLES = Array.from({ length: 20 }, (_, i) => ({
  id: i,
  left: `${(i * 19 + 4) % 95}%`,
  delay: `${-((i * 1.6) % 14)}s`,
  duration: `${9 + (i % 7) * 2.1}s`,
  size: 11 + (i % 4) * 4,
  opacity: 0.25 + (i % 4) * 0.1,
}));

export const ThemeAtmosphere = memo(function ThemeAtmosphere({
  presetId,
  effect,
  backgroundImage,
  backgroundBlur = 2,
  backgroundDim = 25,
}: ThemeAtmosphereProps) {
  const safeWallpaper = sanitizeImageDataUrl(backgroundImage);
  return (
    <>
      {safeWallpaper && (
        <div className="custom-wallpaper-wrap" aria-hidden="true">
          <div
            className="custom-wallpaper-img"
            style={{
              backgroundImage: `url("${safeWallpaper}")`,
              filter: backgroundBlur > 0 ? `blur(${backgroundBlur}px)` : undefined,
              transform: backgroundBlur > 0 ? 'scale(1.04)' : undefined,
            }}
          />
          <div
            className="custom-wallpaper-dim"
            style={{ backgroundColor: `rgba(10, 10, 12, ${Math.max(0, Math.min(0.8, backgroundDim / 100))})` }}
          />
        </div>
      )}
      <div className={`theme-atmosphere preset-atmo-${presetId}`} aria-hidden="true">
      {/* Ambient Particles */}
      {effect !== 'none' &&
        PARTICLES.map((p, idx) => (
          <span
            key={p.id}
            className={`atmo-particle atmo-${effect}`}
            style={{
              left: p.left,
              top: effect === 'stars' ? `${(idx * 27 + 6) % 75}%` : undefined,
              animationDelay: p.delay,
              animationDuration: effect === 'stars' ? `${2.4 + (idx % 5) * 0.8}s` : p.duration,
              fontSize: `${p.size}px`,
              opacity: p.opacity,
            }}
          >
            {effect === 'hearts' && '♥'}
            {effect === 'snowflakes' && '❄'}
            {effect === 'stars' && '✦'}
            {effect === 'leaves' && '✿'}
            {effect === 'blossoms' && '🌸'}
            {effect === 'blocks' && (idx % 2 === 0 ? '▪' : '◆')}
          </span>
        ))}

      {/* WINTER SNOW SCENERY: Snowy hills + Snowman + Pine trees + Flying Santa silhouette */}
      {presetId === 'winter-snow' && (
        <>
          <div className="santa-flyby">
            <svg width="130" height="42" viewBox="0 0 130 42" fill="none">
              {/* Reindeer + Sleigh silhouette */}
              <path
                d="M8 29 C18 29, 26 24, 34 26 L44 26 L46 18 L52 18 L50 26 L56 26 C60 26, 62 22, 60 19 L55 19"
                stroke="#355C8A"
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="#4E79AD"
              />
              <circle cx="38" cy="17" r="5" fill="#D94E28" />
              <path d="M35 13 L41 13 L38 7 Z" fill="#D94E28" />
              <circle cx="38" cy="7" r="2" fill="#FFFFFF" />
              {/* Reindeer */}
              <ellipse cx="86" cy="23" rx="8" ry="4.5" fill="#6D4C3D" />
              <circle cx="95" cy="17" r="3" fill="#6D4C3D" />
              <circle cx="98" cy="17" r="1.4" fill="#E63946" />
              <path d="M94 14 L92 9 M96 14 L98 9" stroke="#5A3D31" strokeWidth="1.4" strokeLinecap="round" />
              <line x1="60" y1="22" x2="80" y2="21" stroke="#355C8A" strokeWidth="1" strokeDasharray="2 2" />
            </svg>
          </div>

          <svg className="winter-ground" viewBox="0 0 1440 160" preserveAspectRatio="none">
            <path d="M0,90 Q320,35 720,85 T1440,70 L1440,160 L0,160 Z" fill="#FFFFFF" fillOpacity="0.72" />
            <path d="M0,115 Q420,75 880,115 T1440,100 L1440,160 L0,160 Z" fill="#FFFFFF" fillOpacity="0.92" />
          </svg>

          <div className="winter-snowman">
            <svg width="110" height="126" viewBox="0 0 110 126" fill="none">
              {/* Pine Tree beside snowman */}
              <polygon points="90,34 74,72 106,72" fill="#2E6B5E" />
              <polygon points="90,52 70,92 110,92" fill="#23574B" />
              <rect x="87" y="92" width="6" height="16" fill="#5C4033" />
              {/* Snowman body */}
              <circle cx="42" cy="96" r="24" fill="#FFFFFF" stroke="#C6D9ED" strokeWidth="2" />
              <circle cx="42" cy="61" r="17" fill="#FFFFFF" stroke="#C6D9ED" strokeWidth="2" />
              <circle cx="42" cy="36" r="13" fill="#FFFFFF" stroke="#C6D9ED" strokeWidth="2" />
              {/* Scarf */}
              <rect x="30" y="45" width="24" height="6" rx="3" fill="#D94E28" />
              <path d="M48 48 L56 64 L49 65 L44 50 Z" fill="#D94E28" />
              {/* Top Hat */}
              <rect x="27" y="23" width="30" height="4" rx="2" fill="#1D2A3A" />
              <rect x="32" y="10" width="20" height="14" rx="2" fill="#1D2A3A" />
              <rect x="32" y="20" width="20" height="3" fill="#D94E28" />
              {/* Eyes & Carrot nose */}
              <circle cx="37" cy="33" r="1.8" fill="#1D2A3A" />
              <circle cx="47" cy="33" r="1.8" fill="#1D2A3A" />
              <polygon points="42,35 53,38 42,40" fill="#F27A24" />
              {/* Buttons */}
              <circle cx="42" cy="58" r="2" fill="#1D2A3A" />
              <circle cx="42" cy="66" r="2" fill="#1D2A3A" />
              {/* Stick arms */}
              <path d="M26 58 L10 47 M58 58 L72 48" stroke="#6B4C35" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
        </>
      )}

      {/* ANIME TWILIGHT SCENERY: Shooting star + Anime cityscape + Animated Chibi Neko-chan */}
      {presetId === 'anime-twilight' && (
        <>
          <div className="anime-sky-glow" />
          <div className="anime-shooting-star" />
          <svg className="anime-cityline" viewBox="0 0 1440 130" preserveAspectRatio="none">
            <path
              d="M0,130 L0,85 L45,85 L45,62 L95,62 L95,95 L140,95 L140,50 L210,50 L210,88 L270,88 L270,70 L340,70 L340,100 L420,100 L420,58 L480,58 L480,92 L580,92 L580,68 L650,68 L650,104 L760,104 L760,60 L830,60 L830,90 L940,90 L940,48 L1010,48 L1010,85 L1120,85 L1120,66 L1190,66 L1190,94 L1290,94 L1290,54 L1360,54 L1360,82 L1440,82 L1440,130 Z"
              fill="#120E21"
              fillOpacity="0.65"
            />
          </svg>

          {/* Animated Chibi Anime Neko Mascot (blinking eyes + waving paw + swaying tail) */}
          <div className="anime-chibi-mascot">
            <svg width="108" height="112" viewBox="0 0 108 112" fill="none">
              {/* Tail swaying */}
              <path
                className="chibi-tail"
                d="M78 88 Q98 84 96 64 Q95 54 88 58"
                stroke="#FFB7D5"
                strokeWidth="7"
                strokeLinecap="round"
                fill="none"
              />
              {/* Body */}
              <ellipse cx="54" cy="86" rx="22" ry="18" fill="#FFF7FB" stroke="#FF6B9D" strokeWidth="2.2" />
              {/* Ribbon collar */}
              <rect x="40" y="68" width="28" height="5" rx="2.5" fill="#FF6B9D" />
              <circle cx="54" cy="73" r="3.5" fill="#FFD166" />
              {/* Head + Cat Ears */}
              <polygon points="31,34 26,12 44,24" fill="#FFF7FB" stroke="#FF6B9D" strokeWidth="2.2" />
              <polygon points="77,34 82,12 64,24" fill="#FFF7FB" stroke="#FF6B9D" strokeWidth="2.2" />
              <polygon points="32,30 29,18 40,25" fill="#FFB3CC" />
              <polygon points="76,30 79,18 68,25" fill="#FFB3CC" />
              <ellipse cx="54" cy="46" rx="26" ry="22" fill="#FFF7FB" stroke="#FF6B9D" strokeWidth="2.2" />
              {/* Blush cheeks */}
              <ellipse cx="38" cy="51" rx="4.5" ry="2.5" fill="#FF8FB5" opacity="0.65" />
              <ellipse cx="70" cy="51" rx="4.5" ry="2.5" fill="#FF8FB5" opacity="0.65" />
              {/* Blinking Anime Eyes */}
              <g className="chibi-eyes">
                <ellipse cx="43" cy="44" rx="4" ry="5.5" fill="#2A1D3D" />
                <circle cx="44.5" cy="42" r="1.6" fill="#FFFFFF" />
                <ellipse cx="65" cy="44" rx="4" ry="5.5" fill="#2A1D3D" />
                <circle cx="66.5" cy="42" r="1.6" fill="#FFFFFF" />
              </g>
              {/* Cute mouth */}
              <path d="M50 52 Q52 55 54 52 Q56 55 58 52" stroke="#2A1D3D" strokeWidth="1.8" strokeLinecap="round" fill="none" />
              {/* Waving paw */}
              <g className="chibi-paw">
                <ellipse cx="28" cy="74" rx="7" ry="6" fill="#FFF7FB" stroke="#FF6B9D" strokeWidth="2" />
              </g>
            </svg>
          </div>
        </>
      )}

      {/* MINECRAFT CRAFT SCENERY: Pixel clouds + Grass/Dirt pixel terrain + Torch & Creeper */}
      {presetId === 'minecraft-craft' && (
        <>
          <div className="mc-clouds">
            <svg width="240" height="54" viewBox="0 0 240 54" fill="none" className="mc-cloud-a">
              <rect x="16" y="16" width="64" height="16" fill="#FFFFFF" fillOpacity="0.1" />
              <rect x="32" y="4" width="32" height="12" fill="#FFFFFF" fillOpacity="0.1" />
              <rect x="136" y="24" width="80" height="14" fill="#FFFFFF" fillOpacity="0.08" />
              <rect x="156" y="12" width="40" height="12" fill="#FFFFFF" fillOpacity="0.08" />
            </svg>
          </div>

          {/* Pixel Grass + Dirt Terrain Strip */}
          <div className="mc-terrain" />

          {/* Pixel Torch + Creeper Badge */}
          <div className="mc-torch-corner">
            <svg width="88" height="88" viewBox="0 0 88 88" shapeRendering="crispEdges">
              {/* Pixel Torch */}
              <rect x="16" y="42" width="8" height="40" fill="#6E4B2A" />
              <rect x="16" y="34" width="8" height="8" fill="#F59E0B" className="mc-flame" />
              <rect x="18" y="30" width="4" height="4" fill="#FDE047" className="mc-flame" />
              {/* Pixel Creeper Head */}
              <rect x="40" y="34" width="40" height="40" fill="#56B847" />
              <rect x="44" y="38" width="32" height="32" fill="#4CA63E" />
              <rect x="48" y="44" width="8" height="8" fill="#141813" />
              <rect x="64" y="44" width="8" height="8" fill="#141813" />
              <rect x="56" y="52" width="8" height="6" fill="#141813" />
              <rect x="52" y="56" width="16" height="8" fill="#141813" />
              <rect x="52" y="64" width="4" height="6" fill="#141813" />
              <rect x="64" y="64" width="4" height="6" fill="#141813" />
            </svg>
          </div>
        </>
      )}

      {/* SAKURA HEARTS: Cute kawaii ribbon + bunny */}
      {presetId === 'sakura-hearts' && (
        <div className="sakura-bunny">
          <svg width="92" height="92" viewBox="0 0 92 92" fill="none">
            <ellipse cx="34" cy="24" rx="7" ry="18" fill="#FFFFFF" stroke="#E64980" strokeWidth="2" />
            <ellipse cx="58" cy="24" rx="7" ry="18" fill="#FFFFFF" stroke="#E64980" strokeWidth="2" />
            <ellipse cx="34" cy="25" rx="3.5" ry="11" fill="#FFB8D0" />
            <ellipse cx="58" cy="25" rx="3.5" ry="11" fill="#FFB8D0" />
            <ellipse cx="46" cy="54" rx="24" ry="20" fill="#FFFFFF" stroke="#E64980" strokeWidth="2" />
            <circle cx="38" cy="52" r="2.5" fill="#361926" />
            <circle cx="54" cy="52" r="2.5" fill="#361926" />
            <ellipse cx="32" cy="57" rx="4" ry="2" fill="#FF9EC0" />
            <ellipse cx="60" cy="57" rx="4" ry="2" fill="#FF9EC0" />
            <path d="M44 56 L46 58 L48 56" stroke="#E64980" strokeWidth="2" strokeLinecap="round" />
            <path d="M46 76 C40 70 30 74 34 82 C38 88 46 90 46 90 C46 90 54 88 58 82 C62 74 52 70 46 76 Z" fill="#E64980" />
          </svg>
        </div>
      )}

      {/* STARRY NIGHT: Glowing crescent moon */}
      {presetId === 'starry-night' && (
        <div className="starry-moon">
          <svg width="72" height="72" viewBox="0 0 72 72" fill="none">
            <path
              d="M44 12 C28 15 18 30 22 46 C26 60 40 66 54 60 C40 60 30 50 30 36 C30 24 36 16 44 12 Z"
              fill="#E89B3C"
              fillOpacity="0.85"
            />
          </svg>
        </div>
      )}

      {/* BOTANICAL SAGE: Corner fern silhouette */}
      {presetId === 'botanical-sage' && (
        <div className="botanical-corner">
          <svg width="130" height="120" viewBox="0 0 130 120" fill="none">
            <path d="M18 118 Q40 70 95 24" stroke="#2B7A56" strokeWidth="2.5" strokeOpacity="0.35" />
            <ellipse cx="44" cy="82" rx="16" ry="7" transform="rotate(-30 44 82)" fill="#2B7A56" fillOpacity="0.22" />
            <ellipse cx="64" cy="64" rx="18" ry="7" transform="rotate(-25 64 64)" fill="#2B7A56" fillOpacity="0.25" />
            <ellipse cx="84" cy="44" rx="14" ry="6" transform="rotate(-20 84 44)" fill="#2B7A56" fillOpacity="0.22" />
            <ellipse cx="52" cy="96" rx="15" ry="6" transform="rotate(15 52 96)" fill="#2B7A56" fillOpacity="0.2" />
          </svg>
        </div>
      )}
    </div>
    </>
  );
});
