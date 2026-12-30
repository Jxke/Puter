# Puter design rules

## Shared language

- Use Areal with Arial and sans-serif fallbacks. Set the wordmark as `✳ puter` with the star **before** the name. Keep the star decorative for assistive technology.
- Keep the interface monochrome. Use near-black, white, and neutral grays for text, surfaces, borders, and progress. Communicate state with text and shape as well as tone.
- Use tabular numerals for allowances, reset times, and other changing readings. Preserve clear keyboard focus and accessible control names.

## Desktop

- The panel uses a near-black `#141414` shell, light `#f4f4f4` text, muted `#bcbcbc` text, and subtle translucent white borders. Controls use `#262626` surfaces and 12px corners. Primary actions use a light surface with dark text.
- Use 17px vertical and 18px horizontal panel padding. Keep the shell at 24px corners when open. The header uses a 12px gap. Align the close X vertically with the center of the connection circle and its text. Keep the connection group and close button on the same alignment axis.
- The desktop base is 13px. Use 11–12px for labels and supporting text, 21px for ordinary allowance values, and 34px for the prominent allowance value. The wordmark is 25px with tight tracking. Allowance rows use 9px top and 8px bottom padding, a 102px label column, and a 10px column gap. Use 5px progress bars.
- Show a white circle for connected, a pulsing circle for connecting, and a dark circle for disconnected. Keep the status text visible. The indicator is 10px including a 1px white border and a 6px gap to its label.
- Leave 6px between the 20px star and the name. Center the 13px cross in a 22px close button. Use a 5px gap between section titles and details, including Reset signal and Historical. Keep the weekly reset and pace lines together with a 2px gap and 14px line height.
- Morph the island shell over roughly 440ms when opening and 280ms when closing. Delay content until the shell has room. Keep the compact pill and notification legible as they move with the pet.

## Dashboard

- Use the light monochrome surface (`#f7f7f7` page, white cards, `#111` text). Keep the header and hero compact. The main content is at most 1180px wide with 30px by 42px padding on desktop.
- The hero heading scales from 26px to 48px. The allowance card stacks rows with 16px by 20px padding, a 128px label column, and a 16px column gap. Values are 28px and tracks are 5px high. Use thin neutral dividers.
- At 600px and below, use 16px page padding, a 27px hero heading, 12px meter padding, and a 92px label column. Use 16px form text on small screens. Keep preview controls hidden on compact screens.

## Avatar Studio

- Use a `#161616` page, 14px Areal text, 24px by 30px padding, and a 940px maximum width. The two columns use a 1.15:1 ratio and a 30px gap.
- Preview art on a dotted dark stage with 16px corners. Display poses at 150px square. Use 12px captions and controls, 10px control padding, and 10px control corners. Selected actions use a light fill and dark text.
- Keep import, preview, and apply controls close to the art. Use a 360px dialog with 23px padding and 18px corners for naming and confirmation.

## Motion and review

- Keep the artwork anchored. Use subtle, state-specific movement for idle, tired, resting, queued, sending, completed, and attention states. Reserve the CRT scan effect for sending. Pause hidden animations and respect both reduced-motion preferences and the motion setting.
- Before shipping, check the star order and close alignment, connected/connecting/disconnected states, keyboard focus, contrast, long text and narrow widths, reduced motion, and transitions between compact, open, and notification views. Check the dashboard and Studio alongside the desktop panel for consistent typography and neutral colors.
