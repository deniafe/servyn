import * as path from "node:path";
import { chromium } from "@playwright/test";

const OUTPUT_PDF = path.resolve(process.cwd(), "Servyn_Manual_Testing_Playbook.pdf");

const HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Servyn — Manual Testing Playbook</title>
<style>
  @page {
    size: A4 portrait;
    margin: 0;
  }
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }
  body {
    font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #182720;
    background: #F6F1E6;
    font-size: 10.5pt;
    line-height: 1.5;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .serif {
    font-family: "Fraunces", Georgia, "Times New Roman", serif;
  }
  .kente {
    height: 7px;
    width: 100%;
    background: repeating-linear-gradient(
      90deg,
      #0D3123 0 22px,
      #E9A83B 22px 44px,
      #C8553D 44px 66px,
      #F6F1E6 66px 80px
    );
  }
  .page {
    width: 210mm;
    min-height: 297mm;
    page-break-after: always;
    position: relative;
    display: flex;
    flex-direction: column;
    background: #F6F1E6;
  }
  .page:last-child {
    page-break-after: auto;
  }
  .cover {
    background: #0D3123;
    color: #F6F1E6;
    justify-content: space-between;
  }
  .cover-inner {
    padding: 36px 42px 28px;
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .pill-eyebrow {
    display: inline-block;
    padding: 5px 12px;
    border-radius: 999px;
    border: 1px solid rgba(242, 184, 75, 0.35);
    background: rgba(242, 184, 75, 0.12);
    color: #F2B84B;
    font-size: 8.5pt;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }
  .cover h1 {
    font-size: 38pt;
    line-height: 1.05;
    font-weight: 600;
    margin-top: 18px;
    color: #F6F1E6;
  }
  .cover h1 span {
    color: #F2B84B;
    display: block;
  }
  .cover-lead {
    margin-top: 14px;
    font-size: 11.5pt;
    color: rgba(246, 241, 230, 0.82);
    max-width: 520px;
    line-height: 1.55;
  }
  .stats-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 12px;
    margin-top: 26px;
  }
  .stat-box {
    background: rgba(246, 241, 230, 0.06);
    border: 1px solid rgba(246, 241, 230, 0.14);
    border-radius: 14px;
    padding: 14px 16px;
  }
  .stat-num {
    font-size: 20pt;
    font-weight: 600;
    color: #F2B84B;
  }
  .stat-label {
    font-size: 8.5pt;
    color: rgba(246, 241, 230, 0.72);
    margin-top: 2px;
  }
  .toc-card {
    margin-top: 24px;
    background: rgba(7, 30, 22, 0.7);
    border: 1px solid rgba(246, 241, 230, 0.14);
    border-radius: 16px;
    padding: 18px 22px;
  }
  .toc-title {
    font-size: 8.5pt;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #F2B84B;
    margin-bottom: 12px;
  }
  .toc-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
    border-top: 1px solid rgba(246, 241, 230, 0.08);
    font-size: 9.5pt;
  }
  .toc-row:first-of-type {
    border-top: none;
  }
  .toc-tag {
    display: inline-block;
    min-width: 68px;
    text-align: center;
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(242, 184, 75, 0.16);
    color: #F2B84B;
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 0.06em;
  }
  .toc-name {
    flex: 1;
    color: #F6F1E6;
    font-weight: 500;
  }
  .toc-meta {
    color: rgba(246, 241, 230, 0.65);
    font-size: 8.5pt;
  }
  .cover-footer {
    border-top: 1px solid rgba(246, 241, 230, 0.14);
    padding-top: 12px;
    display: flex;
    justify-content: space-between;
    font-size: 8.5pt;
    color: rgba(246, 241, 230, 0.65);
  }

  /* Inner pages */
  .hdr {
    padding: 14px 36px 10px;
    border-bottom: 1px solid #E7DFCC;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 8pt;
    font-weight: 700;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: #5D6F63;
    background: #FFFDF7;
  }
  .content {
    padding: 20px 36px 18px;
    flex: 1;
  }
  .ftr {
    padding: 10px 36px 14px;
    border-top: 1px solid #E7DFCC;
    display: flex;
    justify-content: space-between;
    font-size: 8pt;
    color: #5D6F63;
  }
  .section-eyebrow {
    font-size: 8pt;
    font-weight: 800;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #B47214;
    margin-bottom: 4px;
  }
  h2.page-title {
    font-size: 19pt;
    font-weight: 600;
    color: #182720;
    margin-bottom: 6px;
  }
  .subtitle {
    font-size: 9.8pt;
    color: #33463C;
    margin-bottom: 14px;
  }
  .accounts-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-bottom: 14px;
  }
  .card {
    background: #FFFDF7;
    border: 1px solid #E7DFCC;
    border-radius: 14px;
    padding: 12px 14px;
    box-shadow: 0 3px 12px rgba(13, 49, 35, 0.05);
  }
  .acct-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 4px;
  }
  .acct-name {
    font-weight: 700;
    font-size: 9.8pt;
    color: #182720;
  }
  .role-pill {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 7.5pt;
    font-weight: 700;
  }
  .pill-cust { background: #E3F0FA; color: #164B73; }
  .pill-vend { background: #E3F3EA; color: #145333; }
  .pill-sell { background: #FDF0D5; color: #8A5309; }
  .pill-adm  { background: #EFE6FA; color: #4E277D; }
  .acct-creds {
    font-size: 8.8pt;
    font-weight: 600;
    color: #0D3123;
    background: #FBF7EC;
    border: 1px solid #E7DFCC;
    border-radius: 8px;
    padding: 5px 8px;
    margin: 5px 0;
  }
  .acct-desc {
    font-size: 8.5pt;
    color: #465A4F;
    line-height: 1.4;
  }
  .callout-warm {
    background: #FDF7E6;
    border: 1px solid #EED69C;
    border-radius: 14px;
    padding: 12px 15px;
    margin-bottom: 12px;
  }
  .callout-warm h3 {
    font-size: 9.2pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #8A5309;
    margin-bottom: 6px;
  }
  .callout-warm ul {
    padding-left: 16px;
    font-size: 8.8pt;
    color: #33463C;
  }
  .callout-warm li + li { margin-top: 4px; }
  .story-banner {
    background: #0D3123;
    color: #F6F1E6;
    border-radius: 16px;
    padding: 16px 20px;
    margin-bottom: 14px;
  }
  .story-banner .story-meta {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 6px;
  }
  .story-banner h2 {
    font-size: 16pt;
    font-weight: 600;
    line-height: 1.2;
    color: #F6F1E6;
    margin-bottom: 8px;
  }
  .story-banner p {
    font-size: 8.8pt;
    color: rgba(246, 241, 230, 0.8);
    line-height: 1.45;
  }
  .step-card {
    background: #FFFDF7;
    border: 1px solid #E7DFCC;
    border-radius: 14px;
    padding: 11px 14px;
    margin-bottom: 10px;
  }
  .step-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 6px;
  }
  .step-title-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .step-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 7px;
    background: #0D3123;
    color: #F2B84B;
    font-size: 8.5pt;
    font-weight: 700;
    flex-shrink: 0;
  }
  .step-title {
    font-size: 10.2pt;
    font-weight: 700;
    color: #182720;
  }
  .step-right {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  .checkbox {
    display: inline-block;
    width: 13px;
    height: 13px;
    border: 1.5px solid #B7AD96;
    border-radius: 3px;
    background: #FFFDF7;
  }
  .step-body {
    font-size: 9pt;
    color: #2A3C33;
    padding-left: 30px;
  }
  .step-body p + p { margin-top: 4px; }
  .verify-box {
    margin-top: 6px;
    background: #EEF7F2;
    border: 1px solid #C5E2D1;
    border-radius: 9px;
    padding: 6px 10px;
    font-size: 8.6pt;
    color: #14482D;
  }
  .verify-box strong { color: #0D3123; }
  .code-pill {
    display: inline-block;
    background: #F4EFE2;
    border: 1px solid #E2D9C2;
    border-radius: 5px;
    padding: 0 5px;
    font-size: 8.3pt;
    font-weight: 600;
    color: #182720;
  }
  table.matrix {
    width: 100%;
    border-collapse: collapse;
    background: #FFFDF7;
    border: 1px solid #E7DFCC;
    border-radius: 12px;
    overflow: hidden;
    font-size: 8.8pt;
  }
  table.matrix th {
    background: #0D3123;
    color: #F2B84B;
    text-align: left;
    padding: 9px 12px;
    font-size: 8pt;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }
  table.matrix td {
    padding: 8px 12px;
    border-top: 1px solid #E7DFCC;
    color: #182720;
  }
  table.matrix tr:nth-child(even) td {
    background: #FBF7EC;
  }
  .signoff {
    margin-top: 16px;
    background: #FFFDF7;
    border: 1px solid #E7DFCC;
    border-radius: 14px;
    padding: 14px 16px;
  }
  .signoff-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 14px;
    margin-top: 10px;
    font-size: 8.5pt;
    color: #5D6F63;
  }
  .line-input {
    border-bottom: 1px dashed #B7AD96;
    height: 20px;
    margin-top: 4px;
  }
</style>
</head>
<body>

<!-- PAGE 1: COVER -->
<section class="page cover">
  <div class="kente"></div>
  <div class="cover-inner">
    <div>
      <span class="pill-eyebrow">Servyn Everyday Testing Guide</span>
      <h1 class="serif">Manual Testing<span>Playbook</span></h1>
      <p class="cover-lead">
        A friendly, step-by-step walkthrough written in everyday language. Follow four real-life stories across Customer, Service Vendor, Product Seller, and Admin accounts to test every part of Servyn—even if it is your very first time using the platform.
      </p>

      <div class="stats-grid">
        <div class="stat-box"><div class="stat-num serif">4</div><div class="stat-label">Real-Life Stories</div></div>
        <div class="stat-box"><div class="stat-num serif">33</div><div class="stat-label">Guided Steps</div></div>
        <div class="stat-box"><div class="stat-num serif">6</div><div class="stat-label">Ready Test Logins</div></div>
        <div class="stat-box"><div class="stat-num serif">60s</div><div class="stat-label">Demo Payout Timer</div></div>
      </div>

      <div class="toc-card">
        <div class="toc-title">What Is Inside This Playbook</div>
        <div class="toc-row">
          <span class="toc-tag">SETUP</span>
          <span class="toc-name">Test Accounts, Email &amp; Password Sign-In, Card Details &amp; 60s Timer</span>
          <span class="toc-meta">Page 2</span>
        </div>
        <div class="toc-row">
          <span class="toc-tag">STORY 1</span>
          <span class="toc-name">Amara Finds &amp; Books Childcare; Nadia Gets Verified &amp; Paid</span>
          <span class="toc-meta">Pages 3–4</span>
        </div>
        <div class="toc-row">
          <span class="toc-tag">STORY 2</span>
          <span class="toc-name">Tunde's African Market Shop, Amara's Seller Switch &amp; Delivery</span>
          <span class="toc-meta">Pages 5–6</span>
        </div>
        <div class="toc-row">
          <span class="toc-tag">STORY 3</span>
          <span class="toc-name">Custom Quotes, Messages, Cancellations, Disputes &amp; Safety</span>
          <span class="toc-meta">Pages 7–8</span>
        </div>
        <div class="toc-row">
          <span class="toc-tag">STORY 4</span>
          <span class="toc-name">Admin Teams, Policy Updates, Analytics &amp; UK Privacy Rights</span>
          <span class="toc-meta">Pages 9–10</span>
        </div>
        <div class="toc-row">
          <span class="toc-tag">MATRIX</span>
          <span class="toc-name">Feature Coverage Checklist &amp; Tester Sign-Off</span>
          <span class="toc-meta">Page 11</span>
        </div>
      </div>
    </div>

    <div class="cover-footer">
      <span>Servyn · Afro-Caribbean Services &amp; African Products Marketplace</span>
      <span>Email &amp; Password + 60s Demo Timers Enabled</span>
    </div>
  </div>
  <div class="kente"></div>
</section>

<!-- PAGE 2: SETUP & ACCOUNTS -->
<section class="page">
  <div class="hdr"><span>Servyn · Manual Testing Playbook</span><span>Setup &amp; Accounts</span></div>
  <div class="content">
    <div class="section-eyebrow">Before You Start</div>
    <h2 class="page-title serif">Test Accounts &amp; Quick Orientation</h2>
    <p class="subtitle">
      Every account below is pre-created and ready for <strong>Email + Password</strong> sign-in at <span class="code-pill">/sign-in</span> (or <span class="code-pill">/admin-login</span> for Tariq and Sadia). If Servyn asks for a 6-digit email verification code on a new browser, enter <span class="code-pill">424242</span>. Anyone new can also register at <span class="code-pill">/sign-up</span> with just an email address and password.
    </p>

    <div class="accounts-grid">
      <div class="card">
        <div class="acct-top"><span class="acct-name">1. Amara Okafor</span><span class="role-pill pill-cust">Customer 1</span></div>
        <div class="acct-creds">qa.customer+clerk_test@example.com &nbsp;·&nbsp; ServynQA#2026!</div>
        <div class="acct-desc">Books Nadia's childcare &amp; hair services in Story 1, and activates Seller mode on the same account in Story 2.</div>
      </div>
      <div class="card">
        <div class="acct-top"><span class="acct-name">2. Kwame Mensah</span><span class="role-pill pill-cust">Customer 2</span></div>
        <div class="acct-creds">qa.customer2+clerk_test@example.com &nbsp;·&nbsp; ServynQA#2026!</div>
        <div class="acct-desc">Shops Tunde's African Market storefront in Story 2 and tests quotes, chat, disputes, and privacy tools in Stories 3–4.</div>
      </div>
      <div class="card">
        <div class="acct-top"><span class="acct-name">3. Nadia Boateng</span><span class="role-pill pill-vend">Service Vendor</span></div>
        <div class="acct-creds">qa.vendor+clerk_test@example.com &nbsp;·&nbsp; ServynQA#2026!</div>
        <div class="acct-desc">Offers Manchester hair &amp; childcare services, manages her calendar, replies to reviews, and tracks earnings.</div>
      </div>
      <div class="card">
        <div class="acct-top"><span class="acct-name">4. Tunde Adeyemi</span><span class="role-pill pill-sell">Product Seller</span></div>
        <div class="acct-creds">qa.seller+clerk_test@example.com &nbsp;·&nbsp; ServynQA#2026!</div>
        <div class="acct-desc">Runs <em>Tunde's Lagos Pantry &amp; Craft</em>, lists retail &amp; bulk products, ships orders, and answers wholesale enquiries.</div>
      </div>
      <div class="card">
        <div class="acct-top"><span class="acct-name">5. Tariq Hassan</span><span class="role-pill pill-adm">Super Admin</span></div>
        <div class="acct-creds">qa.superadmin+clerk_test@gmail.com &nbsp;·&nbsp; ServynQA#2026!</div>
        <div class="acct-desc">Full admin access at <span class="code-pill">/admin-login</span>: approves verifications, resolves disputes, invites staff, and views analytics.</div>
      </div>
      <div class="card">
        <div class="acct-top"><span class="acct-name">6. Sadia Patel</span><span class="role-pill pill-adm">Support Admin</span></div>
        <div class="acct-creds">qa.supportadmin+clerk_test@gmail.com &nbsp;·&nbsp; ServynQA#2026!</div>
        <div class="acct-desc">Support-only admin used in Story 4 to verify that specialist staff only see support queues and not finance/payments.</div>
      </div>
    </div>

    <div class="callout-warm">
      <h3>Everyday Tips for Smooth Testing</h3>
      <ul>
        <li><strong>Finding your way around:</strong> The top bar always has <em>Browse</em>, <em>Services</em>, and <em>Market</em> in the middle, plus your <em>Basket</em>, <em>Notifications Bell</em>, <em>Messages</em> icon, <em>List a service</em> button, and <em>Workspace Switcher</em> on the right.</li>
        <li><strong>Paying without real money:</strong> Whenever you reach checkout, use test card <span class="code-pill">4242 4242 4242 4242</span> with any future date (e.g. <span class="code-pill">12/28</span>) and any 3 digits (e.g. <span class="code-pill">424</span>).</li>
        <li><strong>60-Second Demo Auto-Release Timer:</strong> On the live site, protected payments wait 48 hours (services) or 7 days (delivered products) before paying out automatically. In testing, both timers are set to <strong>60 seconds</strong> so you can watch the live countdown reach zero and release the money right in front of you.</li>
        <li><strong>Tip for switching people:</strong> Use a normal browser window for your Customer, a Private/Incognito window for Nadia or Tunde, and a second browser profile for Tariq so you do not have to sign out repeatedly.</li>
      </ul>
    </div>
  </div>
  <div class="ftr"><span>Servyn Everyday QA Playbook</span><span>Page 2 of 11</span></div>
</section>

<!-- PAGE 3: STORY 1 (STEPS 1-5) -->
<section class="page">
  <div class="hdr"><span>Servyn · Manual Testing Playbook</span><span>Story 1 · Services &amp; Childcare</span></div>
  <div class="content">
    <div class="story-banner">
      <div class="story-meta"><span class="pill-eyebrow">Story 1 · Steps 1–5</span><span>Amara · Nadia · Tariq</span></div>
      <h2 class="serif">Amara Finds &amp; Books Childcare; Nadia Gets Verified &amp; Paid</h2>
      <p>Amara is a mum in Manchester searching for trusted weekend childcare and hair braiding. Nadia is a local specialist joining Servyn, and Tariq reviews her safety documents from the admin desk.</p>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">01</span><span class="step-title">Exploring Servyn as a First-Time Visitor</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Amara (signed out)</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p>Open the home page (<span class="code-pill">/</span>) and click through <strong>Services</strong> (<span class="code-pill">/services</span>), <strong>Categories</strong> (<span class="code-pill">/categories</span>), <strong>Manchester</strong> (<span class="code-pill">/locations/manchester</span>), <strong>Guides</strong> (<span class="code-pill">/guides</span>), and <strong>Pricing</strong> (<span class="code-pill">/pricing</span>).</p>
        <div class="verify-box"><strong>What you should see:</strong> A cookie choice bar appears on your first visit—accept or customise it and confirm it stays dismissed as you browse local pages.</div>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">02</span><span class="step-title">Inviting Nadia &amp; Completing Vendor Setup</span></div>
        <div class="step-right"><span class="role-pill pill-adm">Tariq</span><span class="role-pill pill-vend">Nadia</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Tariq</strong> signs in at <span class="code-pill">/admin-login</span>, opens <strong>Recruitment</strong> (<span class="code-pill">/admin/recruitment</span>), checks the 50-vendor Manchester launch tracker, and creates an invitation link. <strong>Nadia</strong> opens that link and walks through <span class="code-pill">/onboarding/vendor</span>.</p>
        <div class="verify-box"><strong>What you should see:</strong> A guided wizard asking Nadia to confirm she is 18+, add her business details, set her Manchester area, add her first service, upload her ID, connect payouts (<span class="code-pill">/vendor/connect</span>), and accept terms.</div>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">03</span><span class="step-title">Childcare Safety Checks &amp; Admin Approval</span></div>
        <div class="step-right"><span class="role-pill pill-vend">Nadia</span><span class="role-pill pill-adm">Tariq</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Nadia</strong> completes <span class="code-pill">/onboarding/childcare-verification</span> (ID, DBS status, references, qualifications, insurance, safeguarding declaration). <strong>Tariq</strong> opens <span class="code-pill">/admin/verification</span>, inspects her uploaded files, and clicks <strong>Approve</strong>.</p>
        <div class="verify-box"><strong>What you should see:</strong> Nadia's public page (<span class="code-pill">/vendors/nadia-hair-childcare-qa</span>) shows her verified badge and a clear <em>"What Servyn checks and doesn't"</em> explanation.</div>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">04</span><span class="step-title">Nadia's Dashboard, Fee Waiver &amp; Profile Coach</span></div>
        <div class="step-right"><span class="role-pill pill-vend">Nadia</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Nadia</strong> visits <span class="code-pill">/vendor</span>, clicks her Early-Adopter badge to see her launch fee waiver, reads her Profile Coach score (0–100) and clicks <strong>Refresh tips</strong>. She then sets her weekly hours on <span class="code-pill">/vendor/availability</span> and publishes a service on <span class="code-pill">/vendor/services</span>.</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">05</span><span class="step-title">Searching with AI Match vs. Classic Map Search</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Amara</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Amara</strong> signs in at <span class="code-pill">/sign-in</span>, visits <span class="code-pill">/ai-match</span>, agrees to the short privacy notice, and types: <em>"braids or childcare in Manchester this weekend under £80"</em>. She also clicks <strong>Use classic search instead</strong> (<span class="code-pill">/search</span>) to switch between List and Map views.</p>
      </div>
    </div>
  </div>
  <div class="ftr"><span>Servyn Everyday QA Playbook</span><span>Page 3 of 11</span></div>
</section>

<!-- PAGE 4: STORY 1 (STEPS 6-9) -->
<section class="page">
  <div class="hdr"><span>Servyn · Manual Testing Playbook</span><span>Story 1 · Booking &amp; Payouts</span></div>
  <div class="content">
    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">06</span><span class="step-title">Booking Childcare &amp; Paying Safely</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Amara</span><span class="role-pill pill-vend">Nadia</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Amara</strong> clicks <strong>Book</strong> on Nadia's service (<span class="code-pill">/book/[serviceId]</span>), picks a time slot, fills in the Childcare Details (children's ages, emergency contact, parental consent), and pays using the test card <span class="code-pill">4242 4242 4242 4242</span>.</p>
        <p><strong>Nadia</strong> opens <span class="code-pill">/vendor/bookings</span>, accepts the booking if needed, starts the appointment, and clicks <strong>Mark complete</strong>.</p>
        <div class="verify-box"><strong>What you should see:</strong> The confirmation screen calls the payment a <strong>Protected payment</strong>, meaning Nadia only receives the money after the service is finished.</div>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">07</span><span class="step-title">Watching the 60-Second Auto-Release Timer</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Amara</span><span class="role-pill pill-vend">Nadia</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Amara</strong> opens her booking (<span class="code-pill">/bookings/[id]</span>) or completion page (<span class="code-pill">/bookings/[id]/completion</span>). She sees a live ticking countdown (about 60 seconds in testing mode, representing 48 hours in production) and clicks <strong>What happens after 48 hours?</strong></p>
        <p>Either wait ~60 seconds to watch the timer reach zero automatically, or click <strong>Confirm service complete</strong> right away.</p>
        <div class="verify-box"><strong>What you should see:</strong> The payment changes from <em>Held</em> to <em>Released</em>, and Nadia sees her payout in <span class="code-pill">/vendor/earnings</span>.</div>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">08</span><span class="step-title">Leaving a Review, Admin Check &amp; AI Reply Helper</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Amara</span><span class="role-pill pill-adm">Tariq</span><span class="role-pill pill-vend">Nadia</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Amara</strong> writes a review at <span class="code-pill">/bookings/[id]/review</span>. <strong>Tariq</strong> opens <span class="code-pill">/admin/reviews</span>, runs <strong>AI Triage</strong>, and clicks <strong>Publish</strong>. <strong>Nadia</strong> opens <span class="code-pill">/vendor/reviews</span>, clicks <strong>Reply</strong>, picks a tone (<em>Warm / Professional / Empathetic</em>), clicks <strong>Draft with AI</strong>, edits it, and posts.</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">09</span><span class="step-title">Saving Favourites, Rebooking &amp; Accountant Exports</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Amara</span><span class="role-pill pill-vend">Nadia</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Amara</strong> taps the heart icon to favourite Nadia, opens <span class="code-pill">/saved</span>, and clicks <strong>Rebook</strong> to start a prefilled booking.</p>
        <p><strong>Nadia</strong> opens <span class="code-pill">/vendor/exports</span> and downloads a CSV or PDF summary (labelled as <em>"downloadable records you can share with your accountant"</em>).</p>
      </div>
    </div>
  </div>
  <div class="ftr"><span>Servyn Everyday QA Playbook</span><span>Page 4 of 11</span></div>
</section>

<!-- PAGE 5: STORY 2 (STEPS 1-5) -->
<section class="page">
  <div class="hdr"><span>Servyn · Manual Testing Playbook</span><span>Story 2 · African Market &amp; Sellers</span></div>
  <div class="content">
    <div class="story-banner">
      <div class="story-meta"><span class="pill-eyebrow">Story 2 · Steps 1–5</span><span>Tunde · Amara · Kwame · Tariq</span></div>
      <h2 class="serif">Tunde's African Market Shop, Amara's Seller Switch &amp; Delivery</h2>
      <p>Tunde runs <em>Tunde's Lagos Pantry &amp; Craft</em>, selling African groceries and textiles. Kwame shops for everyday and wholesale items, while Amara activates Seller mode using her existing Customer login.</p>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">01</span><span class="step-title">Tunde's Storefront &amp; Adding Retail + Bulk Products</span></div>
        <div class="step-right"><span class="role-pill pill-sell">Tunde</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Tunde</strong> signs in with <span class="code-pill">qa.seller+clerk_test@example.com</span>, visits <span class="code-pill">/seller</span>, checks his storefront settings at <span class="code-pill">/seller/storefront</span>, and opens <span class="code-pill">/seller/products/new</span>.</p>
        <p>He adds two items: (1) a product with retail pricing plus a 5+ unit bulk discount, and (2) an out-of-stock item (<span class="code-pill">stock = 0</span>) to test back-in-stock alerts.</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">02</span><span class="step-title">Amara Switches from Customer to Seller with One Account</span></div>
        <div class="step-right"><span class="role-pill pill-adm">Tariq</span><span class="role-pill pill-cust">Amara</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Tariq</strong> confirms Seller Onboarding Mode is <em>Open</em> in <span class="code-pill">/admin/recruitment</span>. <strong>Amara</strong> (already signed in as a Customer) visits <span class="code-pill">/onboarding/seller</span> and activates her seller profile.</p>
        <div class="verify-box"><strong>What you should see:</strong> No second email or password is created. Amara uses the <strong>Workspace Switcher</strong> in the top navbar to flip between <em>Customer</em> and <em>Seller</em>.</div>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">03</span><span class="step-title">Browsing the Market, Delivery Estimates &amp; Stock Alerts</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="role-pill pill-sell">Tunde</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Kwame</strong> (<span class="code-pill">qa.customer2+clerk_test@example.com</span>) browses <span class="code-pill">/market</span>, opens Tunde's products, zooms in on photos, enters a UK postcode in <strong>Delivery Estimate</strong>, and clicks <strong>Notify me</strong> on the out-of-stock item. <strong>Tunde</strong> restocks it at <span class="code-pill">/seller/products/[id]</span> and Kwame receives an alert.</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">04</span><span class="step-title">Basket, Saved Addresses &amp; Stripe Checkout</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Kwame</strong> adds items to his basket (<span class="code-pill">/cart</span>), saves a delivery address in <span class="code-pill">/account/addresses</span>, and checks out at <span class="code-pill">/checkout</span> with the test card.</p>
        <div class="verify-box"><strong>What you should see:</strong> <span class="code-pill">/orders</span> and <span class="code-pill">/orders/[id]</span> show the order as <em>Confirmed</em> with a <em>Held</em> protected payment.</div>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">05</span><span class="step-title">Order Chat &amp; Seller Quick-Reply Suggestions</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="role-pill pill-sell">Tunde</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Kwame</strong> sends a question in the chat box on <span class="code-pill">/orders/[id]</span>. <strong>Tunde</strong> opens <span class="code-pill">/seller/orders/[id]</span>, clicks <strong>Suggest replies</strong>, picks a draft (notice it only fills the text box and never sends by itself), edits it, and clicks <strong>Send</strong>.</p>
      </div>
    </div>
  </div>
  <div class="ftr"><span>Servyn Everyday QA Playbook</span><span>Page 5 of 11</span></div>
</section>

<!-- PAGE 6: STORY 2 (STEPS 6-9) -->
<section class="page">
  <div class="hdr"><span>Servyn · Manual Testing Playbook</span><span>Story 2 · Fulfilment &amp; Refunds</span></div>
  <div class="content">
    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">06</span><span class="step-title">Shipping, Delivery &amp; the 60-Second Payout Timer</span></div>
        <div class="step-right"><span class="role-pill pill-sell">Tunde</span><span class="role-pill pill-cust">Kwame</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p>On <span class="code-pill">/seller/orders/[id]</span>, <strong>Tunde</strong> marks the order <strong>Processing</strong> → <strong>Shipped</strong> (adding a courier and tracking number) → <strong>Delivered</strong>.</p>
        <div class="verify-box"><strong>What you should see:</strong> Marking it <em>Delivered</em> unlocks the payment for release and starts the <strong>60-second demo auto-release timer</strong> (7 days in production). After ~60 seconds, the payout completes automatically.</div>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">07</span><span class="step-title">Wholesale Bulk Enquiry → Custom Quote → Paid Order</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="role-pill pill-sell">Tunde</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Kwame</strong> opens a product page, clicks <strong>Request Bulk Quote</strong>, and asks Tunde for 20 units. <strong>Tunde</strong> opens <span class="code-pill">/seller/enquiries</span> and sends a custom wholesale quote. <strong>Kwame</strong> opens <span class="code-pill">/account/enquiries</span>, accepts the quote, and pays.</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">08</span><span class="step-title">Returns, Refunds &amp; Product Reviews</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="role-pill pill-sell">Tunde</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p>On an order, <strong>Kwame</strong> clicks <strong>Request Return</strong>; <strong>Tunde</strong> accepts the return on <span class="code-pill">/seller/orders/[id]</span>. On a delivered order, <strong>Kwame</strong> leaves a review at <span class="code-pill">/orders/[id]/review</span> and checks receipts at <span class="code-pill">/account/payments</span>.</p>
        <div class="verify-box"><strong>What you should see:</strong> Accepting a return cancels any pending payout timer and transitions the payment cleanly to <em>Refunded</em>.</div>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">09</span><span class="step-title">Admin Oversight of Orders &amp; Payments</span></div>
        <div class="step-right"><span class="role-pill pill-adm">Tariq</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Tariq</strong> opens <span class="code-pill">/admin/orders</span> and <span class="code-pill">/admin/payments</span> (including the Reconciliation banner and <strong>Refresh</strong> button) to confirm all order and payment records match.</p>
      </div>
    </div>
  </div>
  <div class="ftr"><span>Servyn Everyday QA Playbook</span><span>Page 6 of 11</span></div>
</section>

<!-- PAGE 7: STORY 3 (STEPS 1-5) -->
<section class="page">
  <div class="hdr"><span>Servyn · Manual Testing Playbook</span><span>Story 3 · Quotes, Chat &amp; Safety</span></div>
  <div class="content">
    <div class="story-banner">
      <div class="story-meta"><span class="pill-eyebrow">Story 3 · Steps 1–5</span><span>Kwame · Nadia · Tariq</span></div>
      <h2 class="serif">Custom Event Quotes, Chat, Cancellations, Disputes &amp; Keeping People Safe</h2>
      <p>Kwame asks Nadia for a custom event quote and chats with her directly. When plans change or a disagreement arises, Servyn handles refund previews, evidence uploads, and safety reports fairly.</p>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">01</span><span class="step-title">Requesting &amp; Paying for a Custom Quote</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="role-pill pill-vend">Nadia</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Kwame</strong> submits a custom event quote request; <strong>Nadia</strong> builds and sends an itemised quote from <span class="code-pill">/vendor/quotes</span>; <strong>Kwame</strong> reviews <span class="code-pill">/quotes/[id]</span>, accepts, and pays.</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">02</span><span class="step-title">Using the Messages Workspace &amp; AI Reply Drafts</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="role-pill pill-vend">Nadia</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Kwame</strong> clicks the <strong>Messages</strong> speech-bubble icon in the top navbar (<span class="code-pill">/messages</span>) and chats with Nadia. <strong>Nadia</strong> clicks <strong>AI suggest</strong> for up to 3 tone-labelled drafts, switches threads (verifying old drafts clear automatically), and sends an edited reply. Both check <strong>Conversation Info</strong> for the 90-day retention and privacy notice.</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">03</span><span class="step-title">Checking Cancellation Refunds Before Cancelling</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p>On an upcoming booking (<span class="code-pill">/bookings/[id]</span>), <strong>Kwame</strong> clicks <strong>Cancel Booking</strong> to preview the exact refund calculation (48h / 24–48h / under-24h rules) pinned to that booking's policy version.</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">04</span><span class="step-title">Opening a Dispute, Uploading Proof &amp; Admin Resolution</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="role-pill pill-vend">Nadia</span><span class="role-pill pill-adm">Tariq</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Kwame</strong> clicks <strong>Report a problem</strong> (<span class="code-pill">/disputes/[id]</span>) and uploads a photo as proof. <strong>Nadia</strong> responds in <span class="code-pill">/vendor/disputes</span>. <strong>Tariq</strong> opens <span class="code-pill">/admin/disputes/[id]</span>, clicks <strong>Summarize case with AI</strong>, and issues a resolution (e.g., partial refund).</p>
        <div class="verify-box"><strong>What you should see:</strong> Both Kwame and Nadia see the exact penny-for-penny split on <span class="code-pill">/bookings/[id]/outcome</span>.</div>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">05</span><span class="step-title">Reporting an Urgent Safeguarding Concern</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="role-pill pill-adm">Tariq</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Kwame</strong> visits <span class="code-pill">/safety</span> and <span class="code-pill">/report/safeguarding</span> to submit an urgent childcare safety report. <strong>Tariq</strong> opens <span class="code-pill">/admin/safety</span> and sees it at the top of the priority queue.</p>
      </div>
    </div>
  </div>
  <div class="ftr"><span>Servyn Everyday QA Playbook</span><span>Page 7 of 11</span></div>
</section>

<!-- PAGE 8: STORY 3 (STEPS 6-7) -->
<section class="page">
  <div class="hdr"><span>Servyn · Manual Testing Playbook</span><span>Story 3 · Blocking &amp; Moderation</span></div>
  <div class="content">
    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">06</span><span class="step-title">Reporting Abuse, Blocking Users &amp; Support Review</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="role-pill pill-vend">Nadia</span><span class="role-pill pill-adm">Tariq</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Kwame</strong> reports a message via <span class="code-pill">/report</span> and blocks <strong>Nadia</strong>. <strong>Tariq</strong> opens the ticket in <span class="code-pill">/admin/support/[id]</span>, clicks <strong>Draft reply with AI</strong> (filling a polite UK-English note without sending automatically), and opens the Reported Conversation viewer (which logs the view in the audit trail).</p>
        <div class="verify-box"><strong>What you should see:</strong> Neither Kwame nor Nadia can message, book, or order from each other while blocked. Kwame can view or unblock her anytime at <span class="code-pill">/account/blocked</span>.</div>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">07</span><span class="step-title">Reviewing Flagged Listings</span></div>
        <div class="step-right"><span class="role-pill pill-adm">Tariq</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Tariq</strong> opens <span class="code-pill">/admin/listings</span> and clicks <strong>AI Triage</strong> on a flagged listing to check its risk level, policy flags, plain-English explanation, and copyable reason.</p>
      </div>
    </div>
  </div>
  <div class="ftr"><span>Servyn Everyday QA Playbook</span><span>Page 8 of 11</span></div>
</section>

<!-- PAGE 9: STORY 4 (STEPS 1-6) -->
<section class="page">
  <div class="hdr"><span>Servyn · Manual Testing Playbook</span><span>Story 4 · Admin &amp; Operations</span></div>
  <div class="content">
    <div class="story-banner">
      <div class="story-meta"><span class="pill-eyebrow">Story 4 · Steps 1–6</span><span>Tariq · Sadia · Kwame</span></div>
      <h2 class="serif">Running the Platform — Admin Teams, Policies, Analytics &amp; Privacy Rights</h2>
      <p>Behind the scenes, Tariq invites Sadia to the support team, updates Servyn's terms, reviews live platform charts, and helps Kwame exercise his UK data privacy rights.</p>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">01</span><span class="step-title">Inviting a Support Admin with Gmail-Only Protection</span></div>
        <div class="step-right"><span class="role-pill pill-adm">Tariq → Sadia</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Tariq</strong> opens <span class="code-pill">/admin/admin-users</span>, tries inviting a non-Gmail email (verifying Servyn rejects it), and then invites <span class="code-pill">qa.supportadmin+clerk_test@gmail.com</span> with the <strong>Support</strong> role. <strong>Sadia</strong> signs in at <span class="code-pill">/admin-login</span>.</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">02</span><span class="step-title">Seeing Only What Your Admin Role Allows</span></div>
        <div class="step-right"><span class="role-pill pill-adm">Tariq vs. Sadia</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Tariq</strong> (Super Admin) opens <span class="code-pill">/admin</span> and sees the AI Health Briefing plus all 4 live charts. <strong>Sadia</strong> (Support Admin) opens <span class="code-pill">/admin</span> and sees only Support health/backlog—and trying to visit <span class="code-pill">/admin/payments</span> or <span class="code-pill">/admin/admin-users</span> is blocked.</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">03</span><span class="step-title">Updating Terms &amp; Requiring Re-Acceptance</span></div>
        <div class="step-right"><span class="role-pill pill-adm">Tariq</span><span class="role-pill pill-cust">Kwame</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Tariq</strong> opens <span class="code-pill">/admin/policy</span> and publishes a new policy version requiring re-acceptance. <strong>Kwame</strong> refreshes <span class="code-pill">/dashboard</span>, sees the non-skippable Policy Update popup, and clicks <strong>Accept</strong> to continue.</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">04</span><span class="step-title">Response Targets, Playbooks &amp; Categories</span></div>
        <div class="step-right"><span class="role-pill pill-adm">Tariq</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Tariq</strong> visits <span class="code-pill">/admin/sla</span> (response targets), <span class="code-pill">/admin/ops</span> (team playbooks), and <span class="code-pill">/admin/taxonomy</span> (categories and locations).</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">05</span><span class="step-title">7-Tab Analytics &amp; CSV Exports</span></div>
        <div class="step-right"><span class="role-pill pill-adm">Tariq</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Tariq</strong> opens <span class="code-pill">/admin/analytics</span>, switches across all 7 tabs (<em>Supply, Discovery, Booking Health, Trust, Repeat Usage, Commerce, Search Console</em>), checks Metric Definitions, and downloads a CSV.</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">06</span><span class="step-title">Notifications, Email Previews &amp; Unsubscribe</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="role-pill pill-adm">Tariq</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Kwame</strong> opens <span class="code-pill">/notifications</span>, adjusts preferences at <span class="code-pill">/account/notifications</span>, and tests <span class="code-pill">/unsubscribe</span>. <strong>Tariq</strong> previews email templates at <span class="code-pill">/admin/notification-templates</span>.</p>
      </div>
    </div>
  </div>
  <div class="ftr"><span>Servyn Everyday QA Playbook</span><span>Page 9 of 11</span></div>
</section>

<!-- PAGE 10: STORY 4 (STEPS 7-8) -->
<section class="page">
  <div class="hdr"><span>Servyn · Manual Testing Playbook</span><span>Story 4 · Impersonation &amp; UK GDPR</span></div>
  <div class="content">
    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">07</span><span class="step-title">Read-Only Impersonation &amp; Account Suspension</span></div>
        <div class="step-right"><span class="role-pill pill-adm">Tariq</span><span class="role-pill pill-cust">Kwame</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Tariq</strong> opens Kwame's profile in <span class="code-pill">/admin/users/[id]</span> and clicks <strong>Impersonate</strong>. A clear banner shows he is viewing Kwame's account in read-only mode (no edits or AI actions allowed, and admin pages redirect safely). He clicks <strong>Stop Impersonating</strong>, then tests suspending and reinstating a test user (checking <span class="code-pill">/suspended</span>).</p>
      </div>
    </div>

    <div class="step-card">
      <div class="step-head">
        <div class="step-title-wrap"><span class="step-num">08</span><span class="step-title">UK GDPR Data Export, Deletion Safety Checks &amp; Audit Log</span></div>
        <div class="step-right"><span class="role-pill pill-cust">Kwame</span><span class="role-pill pill-adm">Tariq</span><span class="checkbox"></span></div>
      </div>
      <div class="step-body">
        <p><strong>Kwame</strong> visits <span class="code-pill">/account/privacy</span> and <span class="code-pill">/data-sharing</span>, toggles marketing consent, requests a <strong>GDPR Data Export</strong>, and tries <strong>Delete Account</strong> while he still has an open booking or held payment (confirming Servyn prevents unsafe deletion and explains why).</p>
        <p><strong>Tariq</strong> processes the export in <span class="code-pill">/admin/data-rights</span> and inspects <span class="code-pill">/admin/audit</span> (filtering by person/date and downloading a CSV).</p>
      </div>
    </div>
  </div>
  <div class="ftr"><span>Servyn Everyday QA Playbook</span><span>Page 10 of 11</span></div>
</section>

<!-- PAGE 11: MATRIX & SIGN-OFF -->
<section class="page">
  <div class="hdr"><span>Servyn · Manual Testing Playbook</span><span>Coverage &amp; Sign-Off</span></div>
  <div class="content">
    <div class="section-eyebrow">Traceability &amp; Sign-Off</div>
    <h2 class="page-title serif">Complete Feature Coverage Matrix</h2>
    <p class="subtitle">Every major area of Servyn is covered across Stories 1–4.</p>

    <table class="matrix">
      <thead>
        <tr><th>Feature Area</th><th>Covered In</th></tr>
      </thead>
      <tbody>
        <tr><td><strong>1. Public Discovery, Guides &amp; SEO</strong></td><td>Story 1 (Steps 1, 3), Story 2 (Step 3)</td></tr>
        <tr><td><strong>2. AI Match &amp; Map/Location Search</strong></td><td>Story 1 (Step 5)</td></tr>
        <tr><td><strong>3. One-Account Multi-Role Switching &amp; Onboarding</strong></td><td>Story 1 (Steps 2, 3, 5), Story 2 (Steps 1, 2)</td></tr>
        <tr><td><strong>4. Service Booking Engine &amp; Vendor Operations</strong></td><td>Story 1 (Steps 4, 6, 7, 9), Story 3 (Steps 1, 3)</td></tr>
        <tr><td><strong>5. African Products Marketplace &amp; Seller Operations</strong></td><td>Story 2 (Steps 1–8)</td></tr>
        <tr><td><strong>6. Protected Payments, Fees, Waivers &amp; Disputes</strong></td><td>Story 1 (Steps 2, 6, 7), Story 2 (Steps 6, 8, 9), Story 3 (Steps 3, 4), Story 4 (Step 3)</td></tr>
        <tr><td><strong>7. Reviews, Messaging, Moderation &amp; Notifications</strong></td><td>Story 1 (Step 8), Story 2 (Steps 5, 8), Story 3 (Steps 2, 6, 7), Story 4 (Step 6)</td></tr>
        <tr><td><strong>8. Trust, Safeguarding, Privacy &amp; UK GDPR</strong></td><td>Story 1 (Steps 1, 3), Story 3 (Steps 5, 6), Story 4 (Steps 3, 8)</td></tr>
        <tr><td><strong>9. AI Assistants (Coach, Reply Drafts, Summaries)</strong></td><td>Story 1 (Steps 4, 8), Story 2 (Steps 1, 5), Story 3 (Steps 2, 4, 6, 7), Story 4 (Step 2)</td></tr>
        <tr><td><strong>10. Admin Command Centre, Team Roles &amp; Operations</strong></td><td>Story 1 (Steps 2, 3, 8), Story 2 (Steps 2, 9), Story 3 (Steps 4–7), Story 4 (Steps 1–8)</td></tr>
      </tbody>
    </table>

    <div class="signoff">
      <div class="section-eyebrow">QA Run Sign-Off</div>
      <div class="signoff-grid">
        <div>Tester Name<div class="line-input"></div></div>
        <div>Date &amp; Build / Commit<div class="line-input"></div></div>
        <div>Environment (Local / Preview)<div class="line-input"></div></div>
      </div>
      <div style="margin-top:12px;font-size:8.8pt;color:#33463C;">
        <strong>Overall Result:</strong> &nbsp;
        <span class="checkbox" style="vertical-align:middle;"></span> Pass &nbsp;&nbsp;
        <span class="checkbox" style="vertical-align:middle;"></span> Fail &nbsp;&nbsp;
        <span class="checkbox" style="vertical-align:middle;"></span> Blocked
      </div>
      <div style="margin-top:10px;font-size:8.5pt;color:#5D6F63;">
        Notes / Issues Found:
        <div class="line-input" style="height:34px;"></div>
      </div>
    </div>
  </div>
  <div class="ftr"><span>Servyn Everyday QA Playbook</span><span>Page 11 of 11</span></div>
</section>

</body>
</html>
`;

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(HTML, { waitUntil: "load" });
    await page.pdf({
      path: OUTPUT_PDF,
      format: "A4",
      printBackground: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });
    process.stdout.write(`Generated ${OUTPUT_PDF}\n`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
