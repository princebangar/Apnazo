import { createContext, useContext } from 'react';

/** The floating bottom bar (components/FloatingTabs), same sizes as the customer app. */
export const TAB_BAR_H = 64;
const TAB_BAR_GAP = 16;
const MIN_SYSTEM_INSET = 16; // some phones (full-screen gestures) report 0

/** From the bottom of the screen to the bottom edge of the bar. */
export const tabBarBottom = inset => Math.max(inset, MIN_SYSTEM_INSET) + TAB_BAR_GAP;
/** From the bottom of the screen to just above the bar. */
export const tabBarTop = inset => tabBarBottom(inset) + TAB_BAR_H;

/** How much room a page must leave at its bottom for the bar: 0 on a page that has no bar over it. */
export const TabSpace = createContext(0);
export const useTabSpace = () => useContext(TabSpace);
