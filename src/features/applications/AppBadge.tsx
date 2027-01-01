import { useState } from 'react'
import { Compass, Film, Globe, Music, Play, Settings, ShoppingBag, Tv } from 'lucide-react'

interface BrandSpec {
  label: string
  bg: string
  fg: string
  icon?: typeof Tv
}

function resolveBrand(id: string, title: string): BrandSpec | null {
  const hay = `${id} ${title}`.toLowerCase()
  if (hay.includes('netflix')) return { label: 'N', bg: '#141414', fg: '#E50914' }
  if (hay.includes('youtube')) return { label: 'YT', bg: '#1A0B0B', fg: '#FF2A2A', icon: Play }
  if (hay.includes('amazon') || hay.includes('prime')) return { label: 'prime', bg: '#0B1E2E', fg: '#00A8E1' }
  if (hay.includes('disney')) return { label: 'D+', bg: '#0B1739', fg: '#60A5FA' }
  if (hay.includes('spotify')) return { label: 'SP', bg: '#0D2114', fg: '#1DB954', icon: Music }
  if (hay.includes('appletv') || hay.includes('apple tv')) return { label: 'tv+', bg: '#18181B', fg: '#F4F4F5' }
  if (hay.includes('plex')) return { label: 'PLEX', bg: '#221807', fg: '#E5A00D' }
  if (hay.includes('showmax')) return { label: 'SM', bg: '#0B192C', fg: '#38BDF8' }
  if (hay.includes('dstv')) return { label: 'DStv', bg: '#0A1E33', fg: '#2563EB' }
  if (hay.includes('hbo') || hay.includes('max')) return { label: 'MAX', bg: '#0E122B', fg: '#818CF8' }
  if (hay.includes('browser')) return { label: 'WEB', bg: '#0F1C2A', fg: '#38BDF8', icon: Globe }
  if (hay.includes('livetv') || hay.includes('live tv')) return { label: 'TV', bg: '#1E1114', fg: '#E1263B', icon: Tv }
  if (hay.includes('discovery') || hay.includes('content store') || hay.includes('store'))
    return { label: 'LG', bg: '#23131A', fg: '#F43F5E', icon: ShoppingBag }
  if (hay.includes('settings')) return { label: 'SET', bg: '#1B1E25', fg: '#CBD5E1', icon: Settings }
  if (hay.includes('rakuten') || hay.includes('movie')) return { label: 'MOV', bg: '#1E1B0E', fg: '#EAB308', icon: Film }
  if (hay.includes('guide') || hay.includes('tvguide')) return { label: 'EPG', bg: '#141B26', fg: '#93C5FD', icon: Compass }
  return null
}

export function AppBadge({
  appId,
  title,
  iconUrl,
}: {
  appId: string
  title: string
  iconUrl?: string
}) {
  const [imgFailed, setImgFailed] = useState(false)
  const brand = resolveBrand(appId, title)

  if (iconUrl && !imgFailed) {
    return (
      <img
        src={iconUrl}
        alt=""
        className="h-full w-full object-cover"
        onError={() => setImgFailed(true)}
      />
    )
  }

  if (brand) {
    const Icon = brand.icon
    return (
      <div
        className="flex h-full w-full flex-col items-center justify-center font-black tracking-tight"
        style={{ backgroundColor: brand.bg, color: brand.fg }}
      >
        {Icon ? (
          <Icon className="h-5 w-5" strokeWidth={2.4} />
        ) : (
          <span className={brand.label.length > 3 ? 'text-[10px]' : brand.label.length === 1 ? 'text-xl' : 'text-[12px]'}>
            {brand.label}
          </span>
        )}
      </div>
    )
  }

  return (
    <span className="text-sm font-bold text-zinc-300">
      {title.slice(0, 2).toUpperCase()}
    </span>
  )
}
