import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { useState } from 'react';
import {
  Banner,
  Button,
  Checkbox,
  DeadlineNote,
  Dialog,
  EmptyState,
  Field,
  Money,
  OtpLoginForm,
  Select,
  Sheet,
  StatusChip,
  Stepper,
  SyncBar,
  Table,
  Tabs,
  type SyncBarState,
} from './index';

describe('Field / Select / Checkbox labels (A11Y-05)', () => {
  it('links label, hint and error to the input', () => {
    render(<Field label="Mobile number" hint="10 digits" error="Required" />);
    const input = screen.getByLabelText('Mobile number');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('10 digits Required');
  });
  it('has no aria-invalid / describedby without hint or error', () => {
    render(<Field label="Name" />);
    const input = screen.getByLabelText('Name');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });
  it('labels select and checkbox', () => {
    render(
      <>
        <Select label="Diet" options={[{ value: 'veg', label: 'Veg' }]} />
        <Checkbox label="Jain" hint="No root vegetables" />
      </>,
    );
    expect(screen.getByLabelText('Diet').tagName).toBe('SELECT');
    expect(screen.getByRole('checkbox', { name: 'Jain' })).toHaveAccessibleDescription('No root vegetables');
  });
});

describe('Button', () => {
  it('is busy and disabled while loading', () => {
    render(<Button loading>Save</Button>);
    const b = screen.getByRole('button', { name: 'Save' });
    expect(b).toBeDisabled();
    expect(b).toHaveAttribute('aria-busy', 'true');
  });
});

function DialogHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Skip Wed lunch?"
        description="You won't be charged."
        actions={
          <>
            <button onClick={() => setOpen(false)}>Cancel</button>
            <button>Skip</button>
          </>
        }
      />
    </>
  );
}

describe('Dialog', () => {
  it('moves focus in, traps Tab, closes on Esc and returns focus', async () => {
    const user = userEvent.setup();
    render(<DialogHarness />);
    const opener = screen.getByRole('button', { name: 'Open' });
    await user.click(opener);

    const dialog = screen.getByRole('dialog', { name: 'Skip Wed lunch?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription("You won't be charged.");
    const cancel = within(dialog).getByRole('button', { name: 'Cancel' });
    const skip = within(dialog).getByRole('button', { name: 'Skip' });
    expect(cancel).toHaveFocus();

    await user.tab();
    expect(skip).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus(); // wrapped
    await user.tab({ shift: true });
    expect(skip).toHaveFocus(); // wrapped backwards

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('makes the background inert while open and restores it on close', async () => {
    const user = userEvent.setup();
    const preInert = document.createElement('div');
    preInert.setAttribute('inert', '');
    document.body.appendChild(preInert);
    const { container } = render(<DialogHarness />);
    await user.click(screen.getByRole('button', { name: 'Open' }));

    const dialog = screen.getByRole('dialog', { name: 'Skip Wed lunch?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const overlay = dialog.parentElement!;
    expect(overlay.parentElement).toBe(document.body);
    expect(container).toHaveAttribute('inert');
    expect(overlay).not.toHaveAttribute('inert');

    await user.keyboard('{Escape}');
    expect(container).not.toHaveAttribute('inert');
    expect(preInert).toHaveAttribute('inert'); // app-owned inert untouched
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
    preInert.remove();
  });

  it('Sheet variant is modal too', () => {
    const { container } = render(<Sheet open onClose={() => {}} title="Pick a slot" />);
    expect(screen.getByRole('dialog', { name: 'Pick a slot' })).toHaveAttribute('aria-modal', 'true');
    expect(container).toHaveAttribute('inert');
  });
});

describe('Tabs keyboard', () => {
  it('supports arrows, Home, End with roving tabindex', async () => {
    const user = userEvent.setup();
    render(
      <Tabs
        label="Cook details"
        items={[
          { id: 'profile', label: 'Profile', panel: <p>Profile panel</p> },
          { id: 'menu', label: 'Menu', panel: <p>Menu panel</p> },
          { id: 'capacity', label: 'Capacity', panel: <p>Capacity panel</p> },
        ]}
      />,
    );
    const [profile, menu, capacity] = screen.getAllByRole('tab');
    expect(profile).toHaveAttribute('aria-selected', 'true');
    expect(menu).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('tabpanel', { name: 'Profile' })).toHaveTextContent('Profile panel');

    await user.click(profile!);
    await user.keyboard('{ArrowRight}');
    expect(menu).toHaveFocus();
    expect(menu).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Menu panel');

    await user.keyboard('{End}');
    expect(capacity).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(profile).toHaveFocus(); // wraps
    await user.keyboard('{ArrowLeft}');
    expect(capacity).toHaveFocus();
    await user.keyboard('{Home}');
    expect(profile).toHaveFocus();
  });
});

describe('Money', () => {
  it('renders ₹ from integer paise with tabular numerals class', () => {
    render(
      <>
        <Money paise={123450} />
        <Money paise={8500} signed />
      </>,
    );
    expect(screen.getByText('₹1,234.50')).toHaveClass('money');
    expect(screen.getByText('+₹85.00')).toBeInTheDocument();
  });
});

describe('SyncBar live regions (RIDAPP-AC-10)', () => {
  it('announces routine state politely and new problems assertively once', () => {
    const { rerender } = render(<SyncBar state={{ kind: 'offline', pending: 3 }} onSendNow={() => {}} />);
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('3 actions waiting — will send when online');
    expect(screen.getByRole('button', { name: 'Send now' })).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    expect(alert).toBeEmptyDOMElement();

    const attn = (count: number): SyncBarState => ({ kind: 'attention', count });
    rerender(<SyncBar state={attn(1)} />);
    expect(screen.getByRole('alert')).toHaveTextContent('1 needs attention');

    rerender(<SyncBar state={{ kind: 'synced', at: '12:04' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('All synced · 12:04');
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
  });
});

describe('Stepper', () => {
  it('has labelled +/- buttons and respects bounds', async () => {
    const user = userEvent.setup();
    function H() {
      const [v, setV] = useState(1);
      return <Stepper label="Meals per day" value={v} onChange={setV} min={0} max={2} />;
    }
    render(<H />);
    const inc = screen.getByRole('button', { name: 'Increase Meals per day' });
    await user.click(inc);
    expect(screen.getByRole('group', { name: 'Meals per day' })).toHaveTextContent('2');
    expect(inc).toBeDisabled();
  });

  it('moves focus to the other button when one disables at max/min (not to body)', async () => {
    const user = userEvent.setup();
    function H() {
      const [v, setV] = useState(1);
      return <Stepper label="Seats" value={v} onChange={setV} min={0} max={2} />;
    }
    render(<H />);
    const inc = screen.getByRole('button', { name: 'Increase Seats' });
    const dec = screen.getByRole('button', { name: 'Decrease Seats' });
    inc.focus();
    await user.keyboard('{Enter}');
    expect(inc).toBeDisabled();
    expect(dec).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(dec).not.toBeDisabled();
    expect(dec).toHaveFocus(); // still enabled → focus stays put
    await user.keyboard('{Enter}');
    expect(dec).toBeDisabled();
    expect(inc).toHaveFocus();
  });
});

describe('Table', () => {
  it('exposes aria-sort on sortable headers', async () => {
    const user = userEvent.setup();
    const onSort = vi.fn();
    render(
      <Table
        caption="Cooks"
        columns={[
          { key: 'name', header: 'Name', render: (r: { name: string }) => r.name, sortable: true },
          { key: 'x', header: 'X', render: () => '-' },
        ]}
        rows={[{ name: 'Asha' }]}
        rowKey={(r) => r.name}
        sort={{ key: 'name', dir: 'asc' }}
        onSortChange={onSort}
      />,
    );
    expect(screen.getByRole('table', { name: 'Cooks' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
    await user.click(screen.getByRole('button', { name: /Name/ }));
    expect(onSort).toHaveBeenCalledWith({ key: 'name', dir: 'desc' });
  });
});

describe('Banner / DeadlineNote', () => {
  it('uses alert for errors and status otherwise', () => {
    render(
      <>
        <Banner tone="error" title="Failed" />
        <Banner tone="info" title="FYI" />
      </>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Failed');
    expect(screen.getByRole('status')).toHaveTextContent('FYI');
  });
  it('shows warning state within 2h and locked after the deadline', () => {
    const deadline = '2026-12-15T16:30:00Z'; // Tue 22:00 IST
    const { rerender, container } = render(
      <DeadlineNote deadlineAt={deadline} now={new Date('2026-12-15T15:30:00Z')} />,
    );
    expect(container).toHaveTextContent('Change by Tue 22:00 · in 1h');
    expect(container.firstChild).toHaveClass('deadline-soon');
    rerender(<DeadlineNote deadlineAt={deadline} now={new Date('2026-12-15T17:00:00Z')} />);
    expect(container).toHaveTextContent('Locked since Tue 22:00');
  });
});

describe('OtpLoginForm', () => {
  it('validates phone, requests code, then verifies', async () => {
    const user = userEvent.setup();
    const onRequestCode = vi.fn().mockResolvedValue({ resendAfterSec: 0 });
    const onVerifyCode = vi.fn().mockResolvedValue(undefined);
    render(<OtpLoginForm appName="Dabba" onRequestCode={onRequestCode} onVerifyCode={onVerifyCode} />);

    await user.click(screen.getByRole('button', { name: 'Send code' }));
    expect(screen.getByLabelText('Mobile number')).toHaveAccessibleDescription(/Enter a 10-digit/);

    await user.type(screen.getByLabelText('Mobile number'), '98765 43210');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    expect(onRequestCode).toHaveBeenCalledWith('9876543210');

    const code = await screen.findByLabelText('One-time code');
    expect(code).toHaveAttribute('autocomplete', 'one-time-code');
    expect(code).toHaveAttribute('inputmode', 'numeric');
    await user.type(code, '123456');
    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Verify' }));
    });
    expect(onVerifyCode).toHaveBeenCalledWith('123456');
  });
});

describe('axe (A11Y-11)', () => {
  it('kitchen sink has no serious/critical violations', async () => {
    const { container } = render(
      <main>
        <h1>Kitchen sink</h1>
        <Field label="Name" hint="As on ID" />
        <Select label="Plan" options={[{ value: 'a', label: 'A' }]} />
        <Checkbox label="Veg only" />
        <Button>Save</Button>
        <StatusChip status="delivered" />
        <Banner tone="warning" title="Change by Tue 22:00" />
        <Money paise={100} />
        <EmptyState title="No orders yet">Orders show up here.</EmptyState>
        <Stepper label="Seats" value={1} onChange={() => {}} />
        <Tabs label="Sections" items={[{ id: 'a', label: 'A', panel: <p>A</p> }]} />
        <SyncBar state={{ kind: 'synced', at: '10:00' }} />
      </main>,
    );
    const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(bad.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
