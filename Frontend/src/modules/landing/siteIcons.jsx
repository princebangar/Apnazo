// The line icons the public pages can use, by name: the content (services.js, content.js, Master > Website) says "Bike", not a component.
import {
  Ambulance, BadgeCheck, BadgePercent, BarChart3, BedDouble, BellRing, Bike, BookOpen, Briefcase, BrushCleaning, Building2, Bus, CakeSlice,
  Calendar, CalendarCheck, Camera, Car, CarTaxiFront, Carrot, Check, ChefHat, Clock, Coffee, CreditCard, Droplet, Dumbbell, FileText, Fish,
  Flame, FlaskConical, Fuel, Gift, Globe, GraduationCap, Hammer, HandCoins, Headphones, Heart, HeartHandshake, History, Hotel, House, KeyRound,
  Landmark, Laptop, LayoutDashboard, LayoutGrid, Leaf, LifeBuoy, ListChecks, MapPin, Megaphone, MessageCircle, Milk, MousePointerClick, Music,
  Navigation, PackageCheck, PaintRoller, Palmtree, PartyPopper, PawPrint, Phone, Plane, Plug, Power, Rocket, RotateCcw, Scissors, Search,
  ShieldCheck, Shirt, ShoppingBag, ShoppingBasket, ShoppingCart, SlidersHorizontal, Smartphone, Sofa, Sparkles, SprayCan, Sprout, Star,
  Stethoscope, Store, Tag, ThumbsUp, Ticket, TicketPercent, Train, Truck, UserCheck, UserPlus, Users, UtensilsCrossed, Video, Wallet, Wheat,
  Wifi, Wind, Wrench, Zap,
} from 'lucide-react'

export const SITE_ICONS = {
  Ambulance, BadgeCheck, BadgePercent, BarChart3, BedDouble, BellRing, Bike, BookOpen, Briefcase, BrushCleaning, Building2, Bus, CakeSlice,
  Calendar, CalendarCheck, Camera, Car, CarTaxiFront, Carrot, Check, ChefHat, Clock, Coffee, CreditCard, Droplet, Dumbbell, FileText, Fish,
  Flame, FlaskConical, Fuel, Gift, Globe, GraduationCap, Hammer, HandCoins, Headphones, Heart, HeartHandshake, History, Hotel, House, KeyRound,
  Landmark, Laptop, LayoutDashboard, LayoutGrid, Leaf, LifeBuoy, ListChecks, MapPin, Megaphone, MessageCircle, Milk, MousePointerClick, Music,
  Navigation, PackageCheck, PaintRoller, Palmtree, PartyPopper, PawPrint, Phone, Plane, Plug, Power, Rocket, RotateCcw, Scissors, Search,
  ShieldCheck, Shirt, ShoppingBag, ShoppingBasket, ShoppingCart, SlidersHorizontal, Smartphone, Sofa, Sparkles, SprayCan, Sprout, Star,
  Stethoscope, Store, Tag, ThumbsUp, Ticket, TicketPercent, Train, Truck, UserCheck, UserPlus, Users, UtensilsCrossed, Video, Wallet, Wheat,
  Wifi, Wind, Wrench, Zap,
}

/** An icon by name; a name this build does not have shows a sparkle, never a broken page. */
export function SiteIcon({ name, size = 20, strokeWidth = 2 }) {
  const Icon = SITE_ICONS[name] || Sparkles
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" />
}
