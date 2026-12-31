import { canEdit, type ClientState } from "./shared";

export type TourState = Pick<
  ClientState,
  "me" | "bio" | "hosted" | "preview" | "practice" | "live" | "mail"
>;
export type Topic = {
  id: string;
  name: string;
  title: string;
  steps: [string, string, string];
  destination: number | "import" | "ideas";
};

export function tourTopics(s: TourState): Topic[] {
  const edit = canEdit(s.me);
  const owner = s.me.email === s.bio.owner;
  const admin = s.me.email === s.bio.admin;
  const approve = owner || (s.me.role === "Approver" && s.me.delegated);
  const topics: Topic[] = [
    {
      id: "overview",
      name: "Overview",
      title: "Plan your next move",
      destination: 0,
      steps: [
        edit && !s.practice
          ? "Run full search checks Australian town planning jobs, watched employers and local events. Wait for the worker to finish. It never submits applications."
          : "Open a metric to see matching jobs, drafts waiting for review, submitted applications or interviews.",
        "Open a total to see the jobs behind it. Check Needs attention for deadlines and follow-ups.",
        s.preview
          ? "Use the flask in the top bar to switch between practice and real listings. Practice uses sample records and cannot send email."
          : "Use the sidebar to change sections. On a phone, tap the menu in the top left. The help button reopens this tour.",
      ],
    },
    {
      id: "profile",
      name: "Profile & portfolio",
      title: "Prepare the candidate profile",
      destination: 7,
      steps: [
        edit
          ? "Enter contact details, availability and verified experience. Choose Save profile before preparing a draft."
          : "Check the contact details, availability and verified experience. Ask an editor to correct anything outdated.",
        owner
          ? "Check your work conditions and visa expiry in VEVO before confirming them here. You also control consent for AI drafting."
          : "Only the candidate can confirm visa conditions, expiry and consent for AI drafting.",
        "Compare the three master résumés and download a PDF or DOCX. Use the project portfolio to find evidence for selection criteria.",
      ],
    },
    {
      id: "feed",
      name: "Job feed",
      title: "Check the sponsorship offer",
      destination: 1,
      steps: [
        "Daily picks shows up to 20 vacancies. Earlier openings fill gaps when fewer are new. Choose Active to see all matches, including expressions of interest.",
        "Filter by location or sponsorship. Offers rank first under Best match. Check work rights, sponsorship and deadlines in Original listing.",
        edit
          ? "Bookmark promising roles to find them in Saved. You can restore a dismissed application from Dismissed."
          : "Use Saved to see the team’s shortlist. Search by employer or sort by deadline.",
      ],
    },
  ];
  if (edit)
    topics.push({
      id: "import",
      name: "Import job",
      title: "Bring in a vacancy",
      destination: "import",
      steps: [
        s.practice
          ? "Choose Import job and paste the listing URL and advertisement."
          : "Choose Import job, paste the employer’s original link and select Extract from URL. Paste the advert yourself if extraction fails.",
        "Check the employer, city, state, dates and full description. Keep the original wording about sponsorship.",
        "Choose Check & prepare application. Only qualifying Australian town planning roles reach the Review queue.",
      ],
    });
  topics.push(
    {
      id: "draft",
      name: "Review queue",
      title: "Tailor the draft to the role",
      destination: 2,
      steps: [
        "Open a draft. Compare the Letter and Résumé with the listing, then check Criteria, Portfolio and Screening.",
        edit
          ? "Check Employer research for context. Replace general claims with a specific project, your contribution and its result."
          : "Look for a project that demonstrates each requirement. Flag unsupported claims for the person editing the draft.",
        edit
          ? "Save revision before exporting. Recover text from Earlier versions. Rebuild replaces the draft using the current profile."
          : "Download the documents for review. Only editors and approvers can save changes.",
      ],
    },
    {
      id: "submit",
      name: "Approval & submission",
      title: "Review before submitting",
      destination: 2,
      steps: [
        "Check the Email recipient and attachments against the listing. Open Review and resolve the warnings.",
        (approve
          ? "Approve revision only after checking every statement. Editing clears approval."
          : "The candidate or a delegated approver must approve the exact revision.") +
          (s.live && s.mail
            ? " The same person must confirm sending within 24 hours."
            : " Email sending is currently off."),
        edit && !s.practice
          ? "For a portal, use Copy portal prefill with the browser extension on the matching site. Check every field, submit there, then confirm the submission here."
          : "Portal submissions happen on the employer’s site. The team should confirm submission only after the employer receives it.",
      ],
    },
    {
      id: "track",
      name: "Applications",
      title: "Track replies and interviews",
      destination: 3,
      steps: [
        edit
          ? "Open a submitted card and use Progress to record a reply, stage or notes. On desktop you can also drag the card between stages."
          : "Open a card and read Progress to see its stage, notes and follow-up.",
        "If you see Check receipt, check the mailbox before trying again. Review the follow-up draft if a response is overdue.",
        "Open Interview to practise questions for the role. Describe what you did and how it affected the outcome.",
      ],
    },
    {
      id: "network",
      name: "Networking",
      title: "Turn an event into a contact",
      destination: 4,
      steps: [
        "Filter Events by distance and online access. Open Prepare for this event to plan an introduction.",
        edit
          ? "Save an event to your shortlist, choose Register on the organiser’s site and use Calendar to download a reminder."
          : "Open Register for the organiser’s page or Calendar to download a reminder.",
        edit
          ? "Afterwards, mark attendance. In Contacts choose + Contact, record the conversation and set a follow-up date."
          : "Check Contacts for conversations, referral stages and follow-up reminders.",
      ],
    },
    {
      id: "employers",
      name: "Employers",
      title: "Watch the right employers",
      destination: 5,
      steps: [
        edit
          ? "Choose + Employer and enter the organisation’s name. Add a public careers page or job feed that permits automated reading."
          : "Browse the watchlist for employers the team is tracking.",
        edit
          ? "To update a feed, add the same employer name with the new URL. Use the bin to remove it from the watchlist."
          : "Follow a Careers feed link to check current openings.",
        "Open the listed roles and check each sponsorship quote. Being on the watchlist does not establish sponsorship.",
      ],
    },
    {
      id: "insights",
      name: "Insights",
      title: "See what leads to interviews",
      destination: 6,
      steps: [
        "Check the totals for submissions, replies, interviews and offers. Keep the stages in Applications up to date.",
        "Use the dropdown to compare groups such as employer, source or résumé track.",
        "Conversion uses submissions at least 28 days old. Read Weekly review and wait for enough results before changing strategy.",
      ],
    },
  );
  if (admin || owner)
    topics.push({
      id: "accounts",
      name: "Accounts",
      title: admin ? "Manage team access" : "Control who can approve",
      destination: 8,
      steps: admin
        ? [
            "Enter a Google or Microsoft email, choose Viewer, Editor or Approver, then select Add user. The matching sign-in provider must be configured.",
            "Use Edit to change access or Revoke to remove it. Deploy updates controls the local release tool. The candidate grants approval rights separately.",
            "Check Access & activity log to see changes. Keep the private administrator key to yourself.",
          ]
        : [
            "Check the member list. The administrator assigns account roles and controls access to the workspace.",
            "Choose Delegate approval beside an active Approver only if they may approve and send from your connected mailbox.",
            "Use Revoke delegation to withdraw that permission. Review changes in Access & activity log.",
          ],
    });
  topics.push(
    {
      id: "settings",
      name: "Settings",
      title: "Check the daily search",
      destination: 9,
      steps: [
        "Daily discovery shows the 6 am Melbourne schedule, its end date and the remaining search budget. Keep the local worker running.",
        "Open Scan history and Latest scan breakdown to see which sources responded, which pages were skipped and why jobs were excluded.",
        s.preview
          ? "Preview cannot send email. In the live workspace only the candidate can connect Outlook."
          : "Application email shows mailbox and sending status. Only the candidate can connect Outlook. Portal assistant explains how to load the extension.",
      ],
    },
    {
      id: "ideas",
      name: "Suggestions",
      title: "Suggest a better workflow",
      destination: "ideas",
      steps: [
        "Open Suggestions in the sidebar or tap the message icon on mobile. Describe the change and why it would help.",
        "Choose Post suggestion to share it with the team. Keep passwords, API keys and personal details out of the chat.",
        s.hosted
          ? "Release managers can select Build with AI, review the public settings, then choose Test & auto-deploy. Version history restores an earlier dashboard through GitHub."
          : s.practice
            ? "Practice mode cannot deploy changes. Return to the real workspace for release tools."
            : admin || s.me.ship
              ? "For a supported change, choose Implement and inspect the proposal. Test & deploy updates the local app. Rollback restores the previous version."
              : "Members with release access can review and test supported changes in the local app.",
      ],
    },
  );
  return topics;
}
