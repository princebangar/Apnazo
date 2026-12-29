/**
 * An `entering` / `exiting` animation, or none on a phone where the owner has switched animations off ("Remove animations",
 * animation scale off). There the animation library never finishes these, so the view stayed invisible: on Profile the cards with
 * Help, Refer & Earn and Log out were missing. Wrap every entering / exiting in this. The setting is read when the app starts.
 */
export const motionSafe = animation => (global._REANIMATED_IS_REDUCED_MOTION ? undefined : animation);
