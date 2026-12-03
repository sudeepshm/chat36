import { test, expect } from '@playwright/test';

// Minimal 1x1 PNG buffer for valid image upload tests
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

test.describe('Chat36 End-to-End Suite', () => {
  test('Phase 1 & 2: shared 36 Class, group creation, room isolation, and anonymous labels', async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    await pageA.goto('/');
    await pageB.goto('/');

    await expect(pageA.getByTestId('active-group-title')).toContainText('36 Class');
    await expect(pageB.getByTestId('active-group-title')).toContainText('36 Class');

    // Reject blank message
    await pageA.getByTestId('message-input').fill('   ');
    await pageA.getByTestId('send-message-btn').click();
    await expect(pageA.getByTestId('composer-error')).toContainText('blank');

    // Send real-time message & verify XSS plain text
    await pageA.getByTestId('message-input').fill('Hello, 36 Class <script>alert(1)</script>');
    await pageA.getByTestId('send-message-btn').click();

    await expect(pageA.getByTestId('chat-timeline')).toContainText('Hello, 36 Class <script>alert(1)</script>');
    await expect(pageB.getByTestId('chat-timeline')).toContainText('Hello, 36 Class <script>alert(1)</script>');

    // Verify You vs Anonymous labels and persistence across refresh
    await expect(pageA.getByTestId('sender-label').last()).toHaveText('You');
    await expect(pageB.getByTestId('sender-label').last()).toHaveText('Anonymous');

    await pageA.reload();
    await expect(pageA.getByTestId('sender-label').last()).toHaveText('You');

    // Create a second group and verify room isolation
    await pageA.getByTestId('new-group-btn').click();
    await pageA.getByTestId('new-group-name-input').fill('Cloud Lab 2');
    await pageA.getByTestId('create-group-submit-btn').click();

    await expect(pageA.getByTestId('active-group-title')).toContainText('Cloud Lab 2');
    await expect(pageA.getByTestId('chat-timeline')).not.toContainText('Hello, 36 Class');

    // Visitor B finds and joins Cloud Lab 2
    await pageB.getByText('Cloud Lab 2').click();
    await expect(pageB.getByTestId('active-group-title')).toContainText('Cloud Lab 2');

    await ctxA.close();
    await ctxB.close();
  });

  test('Phase 3: image sharing, lightbox view, and rejected invalid files', async ({ browser }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    await pageA.goto('/');
    await pageB.goto('/');

    // Reject invalid file type
    await pageA.getByTestId('image-file-input').setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not an image'),
    });
    await expect(pageA.getByTestId('composer-error')).toContainText('JPEG, PNG, and WebP');
    await expect(pageA.getByTestId('image-preview-box')).toHaveCount(0);

    // Upload valid PNG with caption
    await pageA.getByTestId('image-file-input').setInputFiles({
      name: 'diagram.png',
      mimeType: 'image/png',
      buffer: TINY_PNG,
    });
    await expect(pageA.getByTestId('image-preview-box')).toBeVisible();
    await pageA.getByTestId('image-caption-input').fill('Architecture sketch');
    await pageA.getByTestId('send-image-btn').click();

    // Visitor B sees image + caption and can open lightbox
    await expect(pageB.getByTestId('chat-timeline')).toContainText('Architecture sketch');
    const img = pageB.locator('[data-testid^="chat-image-"]').last();
    await img.click();
    await expect(pageB.getByTestId('image-lightbox')).toBeVisible();

    await ctxA.close();
    await ctxB.close();
  });

  test('Phase 4: polls, multi-choice & single-choice voting, withdrawal, concurrent votes, edit window, expiry, and deletions', async ({
    browser,
  }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const ctxC = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();
    const pageC = await ctxC.newPage();

    await Promise.all([pageA.goto('/'), pageB.goto('/'), pageC.goto('/')]);

    // Creator A publishes a multi-choice poll (default ON)
    await pageA.getByTestId('open-poll-btn').click();
    await expect(pageA.getByTestId('allow-multiple-toggle')).toBeChecked();
    await pageA.getByTestId('poll-question-input').fill('Which topics for review?');
    await pageA.getByTestId('poll-choice-input-0').fill('Firestore');
    await pageA.getByTestId('poll-choice-input-1').fill('Cloud Storage');
    await pageA.getByTestId('add-choice-btn').click();
    await pageA.getByTestId('poll-choice-input-2').fill('Security Rules');
    await pageA.getByTestId('submit-poll-btn').click();

    // All 3 sessions see the poll
    await expect(pageB.getByTestId('poll-question-text').last()).toContainText('Which topics for review?');
    await expect(pageC.getByTestId('poll-question-text').last()).toContainText('Which topics for review?');

    // Visitor B selects two options (1 voter, 2 selections)
    const pollB = pageB.locator('[data-testid^="poll-card-"]').last();
    await pollB.getByTestId('poll-option-opt_0').click();
    await pollB.getByTestId('poll-option-opt_1').click();

    // Creator A receives first-other-visitor in-app notification
    await expect(pageA.getByTestId('in-app-notification')).toBeVisible();

    // Concurrent vote from Visitor C on opt_0
    const pollC = pageC.locator('[data-testid^="poll-card-"]').last();
    await pollC.getByTestId('poll-option-opt_0').click();

    // Verify counts: opt_0 = 2, opt_1 = 1, total voters = 2, total selections = 3
    await expect(pollB.getByTestId('poll-count-opt_0')).toHaveText('2');
    await expect(pollB.getByTestId('poll-count-opt_1')).toHaveText('1');
    await pollB.getByTestId('view-votes-btn').click();
    await expect(pageB.getByTestId('modal-total-voters')).toHaveText('2');
    await expect(pageB.getByTestId('modal-total-selections')).toHaveText('3');
    await pageB.getByRole('button', { name: 'Close' }).click();

    // Withdrawal: Visitor C taps opt_0 again to withdraw
    await pollC.getByTestId('poll-option-opt_0').click();
    await expect(pollC.getByTestId('poll-count-opt_0')).toHaveText('1');

    // Remember visitor B's choices after refresh
    await pageB.reload();
    const pollBAfter = pageB.locator('[data-testid^="poll-card-"]').last();
    await expect(pollBAfter.getByTestId('poll-option-opt_0')).toHaveAttribute('aria-pressed', 'true');

    // Creator A edits question within 15-min window
    const pollA = pageA.locator('[data-testid^="poll-card-"]').last();
    await pollA.getByTestId('edit-poll-btn').click();
    await pollA.getByTestId('edit-poll-question-input').fill('Updated: Which topics for review?');
    await pollA.getByTestId('save-poll-edit-btn').click();
    await expect(pollB.getByTestId('poll-question-text').last()).toContainText('Updated: Which topics for review?');

    // Polls search filter jumps to the poll
    await pageB.getByTestId('polls-filter-btn').click();
    await pageB.getByTestId('polls-search-input').fill('Updated:');
    await pageB.locator('[data-testid^="poll-search-result-"]').first().click();
    await expect(pageB.getByTestId('polls-search-modal')).toHaveCount(0);

    // Delete for me hides from Visitor B only
    await pollBAfter.getByTestId('delete-for-me-btn').click();
    await expect(pollBAfter).toHaveCount(0);
    await expect(pollA).toBeVisible();

    // Delete for everyone removes for all
    await pollA.getByTestId('delete-for-everyone-btn').click();
    await expect(pageC.getByTestId('chat-timeline')).toContainText('This poll was deleted by its creator.');

    await ctxA.close();
    await ctxB.close();
    await ctxC.close();
  });

  test('Phase 4 expiry: poll closes while open and rejects late votes', async ({ browser }) => {
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    await pageA.goto('/');
    await pageB.goto('/');

    // Set closing time 5 seconds in the future
    const soon = new Date(Date.now() + 5500);
    const localIso = new Date(soon.getTime() - soon.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);

    await pageA.getByTestId('open-poll-btn').click();
    await pageA.getByTestId('allow-multiple-toggle').uncheck();
    await pageA.getByTestId('poll-question-input').fill('Quick closing poll?');
    await pageA.getByTestId('poll-choice-input-0').fill('Yes');
    await pageA.getByTestId('poll-choice-input-1').fill('No');
    await pageA.getByTestId('poll-closes-at-input').fill(localIso);
    await pageA.getByTestId('submit-poll-btn').click();

    const pollB = pageB.locator('[data-testid^="poll-card-"]').last();
    await expect(pollB).toBeVisible();

    // Wait for closing time to pass while Visitor B still has it open
    await expect(pollB.getByTestId('poll-closed-badge')).toBeVisible({ timeout: 70_000 });
    await expect(pollB.getByTestId('poll-option-opt_0')).toBeDisabled();

    await ctxA.close();
    await ctxB.close();
  });
});
