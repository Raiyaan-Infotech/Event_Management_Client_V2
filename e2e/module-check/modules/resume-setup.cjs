// Resume Create Event from a booked date (Jamal, 2026-11-23).
// Run with a FRESH account (QA_ENV_FILE pointing at its login): books a date on the Free plan,
// starts Create Event, leaves half way, then checks Continue Setup on the dashboard + My Events,
// resume on the same step, the Exit popup, Start Over, and Save as Draft with only category + title.
// The caller deletes the account after.
module.exports = async (k) => {
    const { page, step, expect, api } = k;
    const PORTAL = k.PORTAL;
    const TITLE = 'QA Resume Test';
    let date = process.env.BOOK_DATE || null;
    let booking = null;

    const startForm = async () => {
        await page.goto(`${PORTAL}/dashboard/events/create?booking=${booking.id}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await page.getByText('Booking Confirmed').waitFor({ timeout: 60000 });
        await page.getByRole('radiogroup', { name: 'Event Category' }).getByRole('radio').first().click();
        await page.getByRole('button', { name: /^Next/ }).click();
        await page.getByPlaceholder(/event title|weds/i).waitFor({ timeout: 20000 });
        await page.getByPlaceholder(/event title|weds/i).fill(TITLE);
        await page.getByPlaceholder('Please enter a tagline').fill('Saved half way');
        await page.waitForTimeout(500); // the save runs after the render
    };

    await step('R0. Find an open date and book it on the Free plan', async () => {
        if (!date) {
            const t = new Date(); t.setDate(t.getDate() + 7);
            const from = t.toISOString().slice(0, 10);
            t.setDate(t.getDate() + 60);
            const r = await api(`/client/availability?from=${from}&to=${t.toISOString().slice(0, 10)}`);
            expect(r.status === 200, `availability ${r.status}`);
            date = r.body.data.days.find((d) => ['available', 'low'].includes(d.status))?.date;
            expect(date, 'no open date in the next two months');
        }
        await page.goto(`${PORTAL}/dashboard/events/book?start=${date}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await page.getByRole('button', { name: /^Book with / }).first().click({ timeout: 60000 });
        await page.getByText('Event Date Booked', { exact: true }).waitFor({ timeout: 30000 });
        const href = await page.getByRole('link', { name: 'Create Event Now' }).getAttribute('href');
        const id = /booking=(\d+)/.exec(href || '')?.[1];
        const r = await api(`/client/bookings/${id}`);
        expect(r.status === 200 && r.body.data.status === 'reserved', `booking ${JSON.stringify(r.body?.data)}`);
        booking = r.body.data;
        return `booking ${booking.id} on ${booking.start_date}`;
    });

    await step('R1. Before starting: dashboard + My Events show "Create Event Now", no Continue Setup', async () => {
        await page.goto(`${PORTAL}/dashboard`, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await page.getByText('Event Date Allotted — Create Your Event Now').waitFor({ timeout: 60000 });
        await page.getByRole('link', { name: 'Create Event Now' }).first().waitFor();
        expect(!(await page.getByRole('link', { name: 'Continue Setup' }).count()), 'Continue Setup before anything was entered');
        await page.goto(`${PORTAL}/dashboard/events`, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await page.getByText('Pending Setup (1)').waitFor({ timeout: 60000 });
        await page.getByRole('link', { name: 'Create Event Now' }).first().waitFor();
        await k.shot('my-events-pending');
    });

    await step('R2. Start the form (category + title on step 2), leave by going to the dashboard', async () => {
        await startForm();
        await k.shot('form-step2');
        await page.goto(`${PORTAL}/dashboard`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    });

    await step('R3. Dashboard: "Continue Setup" + "Step 2 of 7 – Basic Details" + Start Over', async () => {
        await page.getByRole('link', { name: 'Continue Setup' }).first().waitFor({ timeout: 60000 });
        await page.getByText('Step 2 of 7 – Basic Details').first().waitFor();
        await page.getByRole('button', { name: 'Start Over' }).first().waitFor();
        await k.shot('dashboard-continue');
    });

    await step('R4. My Events: Pending Setup row shows Continue Setup', async () => {
        await page.goto(`${PORTAL}/dashboard/events`, { waitUntil: 'domcontentloaded', timeout: 90000 });
        await page.getByText('Pending Setup (1)').waitFor({ timeout: 60000 });
        await page.getByRole('link', { name: 'Continue Setup' }).first().waitFor();
        await page.getByText('Step 2 of 7 – Basic Details').first().waitFor();
        await k.shot('my-events-continue');
    });

    await step('R5. Continue Setup opens step 2 with the title filled + welcome-back toast', async () => {
        await page.getByRole('link', { name: 'Continue Setup' }).first().click();
        await page.getByText('Welcome back', { exact: false }).waitFor({ timeout: 60000 });
        const v = await page.getByPlaceholder(/event title|weds/i).inputValue();
        expect(v === TITLE, `title after resume = "${v}"`);
        await k.shot('resumed');
    });

    await step('R6. Exit popup: answers kept text, Save as Draft offered (no times), "Exit — continue later" -> dashboard', async () => {
        await page.getByRole('button', { name: /^Exit$/ }).first().click();
        const dlg = page.getByRole('dialog');
        await dlg.getByText('your answers are kept on this device', { exact: false }).waitFor({ timeout: 10000 });
        await dlg.getByRole('button', { name: 'Save as Draft' }).waitFor();
        await k.shot('exit-popup');
        await dlg.getByRole('button', { name: 'Exit — continue later' }).click();
        await page.waitForURL(/\/dashboard\/?$/, { timeout: 30000 });
        await page.getByRole('link', { name: 'Continue Setup' }).first().waitFor({ timeout: 60000 });
    });

    await step('R7. Start Over (centre popup) -> back to "Create Event Now"', async () => {
        await page.getByRole('button', { name: 'Start Over' }).first().click();
        const dlg = page.getByRole('dialog');
        await dlg.getByText('Your booked date stays reserved.', { exact: false }).waitFor();
        await dlg.getByRole('button', { name: 'Start Over' }).click();
        await page.getByRole('link', { name: 'Create Event Now' }).first().waitFor({ timeout: 10000 });
        expect(!(await page.getByRole('link', { name: 'Continue Setup' }).count()), 'Continue Setup still shown');
        const b = await api(`/client/bookings/${booking.id}`);
        expect(b.body.data.status === 'reserved', `booking after Start Over = ${b.body.data.status}`);
    });

    await step('R8. Save as Draft with only category + title: draft saved (10:00-18:00), booking used, Pending Setup gone', async () => {
        await startForm();
        await page.getByRole('button', { name: /^Exit$/ }).first().click();
        await page.getByRole('dialog').getByRole('button', { name: 'Save as Draft' }).click();
        await page.waitForURL(/\/dashboard\/events\/?$/, { timeout: 60000 });
        const b = await api(`/client/bookings/${booking.id}`);
        expect(b.body.data.status === 'used' && b.body.data.event_id, `booking after draft = ${JSON.stringify(b.body.data)}`);
        const e = await api(`/client/events/${b.body.data.event_id}`);
        const ev = e.body.data.event ?? e.body.data;
        expect(ev.status === 'draft' && ev.name === TITLE, `event = ${ev.status} ${ev.name}`);
        expect(String(ev.start_time).startsWith('10:00') && String(ev.end_time).startsWith('18:00'), `times ${ev.start_time}-${ev.end_time}`);
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.getByText(TITLE).first().waitFor({ timeout: 60000 });
        expect(!(await page.getByText(/Pending Setup \(\d+\)/).count()), 'Pending Setup still shown');
        await k.shot('draft-saved');
        return `event ${ev.id} draft ${ev.start_time}-${ev.end_time}`;
    });
};
