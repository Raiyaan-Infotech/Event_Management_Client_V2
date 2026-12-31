"use client";

import { usePathname } from "next/navigation";
import { usePageTitle } from "@/hooks/use-page-title";
import { APP_NAME } from "@/lib/brand";

/**
 * Tab titles of the dashboard's CLIENT pages, by path — the same words as each
 * page's heading. Server pages (edit / detail / create) export `metadata`
 * instead and must not be listed here.
 */
const TITLES: Record<string, string> = {
    "": "Dashboard",
    "/agenda": "Agenda",
    "/allocation-requests": "Allocation Requests",
    "/allocation-requests/:id": "Allocation Request",
    "/analytics": "Reports",
    "/billing": "Subscription",
    "/billing/change-plan": "Change Plan",
    "/billing/contact-sales": "Contact Sales",
    "/billing/features": "All Features",
    "/billing/upgrade": "Upgrade Now",
    "/event-categories": "Event Categories",
    "/events": "My Events",
    "/events/:id": "Event",
    "/events/:id/guests": "Event Guests",
    "/events/:id/participants": "Event Participants",
    "/events/:id/rsvps": "Event RSVPs",
    "/events/check-availability": "Check Event Availability",
    "/events/:id/analytics": "Event Analytics",
    "/guests/groups": "Manage Groups",
    "/guests/import": "Import Guests",
    "/guests": "Guests",
    "/messages": "Messages",
    "/messages/notification-templates": "Transactional Notifications",
    "/messages/notifications": "Push Notifications",
    "/messages/notifications/history": "Notification History",
    "/messages/notifications/schedule": "Schedule Push Notification",
    "/messages/send": "Send Message",
    "/notifications": "Notifications",
    "/participants": "Participants",
    "/participants/add": "Add Participant",
    "/participants/:id/edit": "Edit Participant",
    "/profile": "My Profile",
    "/rsvps": "RSVPs",
    "/settings": "Settings",
    "/settings/delete-account": "Delete Account",
    "/settings/security/devices": "Authorized Devices",
    "/settings/security/sessions": "Active Sessions",
    "/settings/security/two-factor": "Two-Factor Authentication",
    "/support": `${APP_NAME} Support Team`,
    "/templates": "Templates",
};

export function DashboardPageTitle() {
    const path = usePathname().replace(/^\/dashboard/, "").replace(/\/\d+(?=\/|$)/g, "/:id");
    usePageTitle(TITLES[path]);
    return null;
}
