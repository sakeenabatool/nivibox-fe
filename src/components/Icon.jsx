import { HugeiconsIcon } from "@hugeicons/react";
import {
    Add01Icon,
    Analytics01Icon,
    ArrowDown01Icon,
    ArrowLeft01Icon,
    ArrowRight01Icon,
    ArrowTurnBackwardIcon,
    Award01Icon,
    Camera01Icon,
    CreditCardIcon,
    Cancel01Icon,
    Clock01Icon,
    Comment01Icon,
    Copy01Icon,
    Delete02Icon,
    Download01Icon,
    HistoryIcon,
    Key01Icon,
    Link01Icon,
    FavouriteIcon,
    Home01Icon,
    Login01Icon,
    Logout01Icon,
    Message01Icon,
    PencilEdit01Icon,
    Refresh01Icon,
    Search01Icon,
    SentIcon,
    Tick02Icon,
    Alert02Icon,
    CancelCircleIcon,
    CheckmarkCircle02Icon,
    LockIcon,
    Shield01Icon,
    SparklesIcon,
    UserAdd01Icon,
    UserBlock01Icon,
    UserEdit01Icon,
    UserGroupIcon,
    UserIcon,
    UserUnlock01Icon
} from "@hugeicons/core-free-icons";

/**
 * The only place icons are chosen. Every action uses the same Hugeicons glyph
 * everywhere it appears, at one size and stroke width.
 */
const icons = {
    feed: Home01Icon,
    dashboard: Analytics01Icon,
    people: UserGroupIcon,
    chats: Message01Icon,
    blocked: UserBlock01Icon,
    profile: UserIcon,
    logout: Logout01Icon,
    login: Login01Icon,
    register: UserAdd01Icon,
    publish: Add01Icon,
    edit: PencilEdit01Icon,
    delete: Delete02Icon,
    save: Tick02Icon,
    cancel: Cancel01Icon,
    comment: Comment01Icon,
    reply: ArrowTurnBackwardIcon,
    send: SentIcon,
    message: Message01Icon,
    block: UserBlock01Icon,
    unblock: UserUnlock01Icon,
    search: Search01Icon,
    retry: Refresh01Icon,
    more: ArrowDown01Icon,
    back: ArrowLeft01Icon,
    next: ArrowRight01Icon,
    photo: Camera01Icon,
    rename: UserEdit01Icon,
    clock: Clock01Icon,
    history: HistoryIcon,
    like: FavouriteIcon,  // outline heart; filled red via the .liked CSS class
    share: SentIcon,      // paper airplane
    review: Shield01Icon,
    approve: CheckmarkCircle02Icon,
    reject: CancelCircleIcon,
    private: LockIcon,
    alert: Alert02Icon,
    sparkle: SparklesIcon,
    payment: CreditCardIcon,
    connect: Link01Icon,
    copy: Copy01Icon,
    download: Download01Icon,
    key: Key01Icon,
    badge: Award01Icon    // purchased app badge (never a "verified" checkmark)
};

/** Decorative icon: hidden from assistive technology; the text label carries the meaning. */
export default function Icon({ name, size = 16 }) {
    return (
        <HugeiconsIcon
            icon={icons[name]}
            size={size}
            strokeWidth={1.75}
            color="currentColor"
            className="icon"
            aria-hidden="true"
            focusable="false"
        />
    );
}
