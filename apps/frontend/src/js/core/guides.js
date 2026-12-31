/**
 * What the Guide button explains, per page. `:id` stands for any id in an address.
 * Names of buttons and fields are in double quotes and must match the page: a test checks it.
 * Topics with `needs` are only shown to people with that permission.
 */
/**
 * @typedef {{ title: string, needs?: string | null, text?: string, steps?: string[] }} Topic
 * @typedef {{ paths: string[], title: string, intro?: string, topics: Topic[] }} Guide
 */

/** @returns {Topic} */
const records = (/** @type {string} */ needs) => ({
  title: 'Correct or remove a record',
  text: 'Press the pencil beside a record to change it, or the bin to delete it. Deleted records cannot be brought back, so the app asks first.',
  needs,
});
/** @returns {Topic} */
const steps = (
  /** @type {string} */ title,
  /** @type {string | null} */ needs,
  /** @type {string[]} */ ...list
) => ({ title, needs, steps: list });
/** @returns {Topic} */
const text = (
  /** @type {string} */ title,
  /** @type {string} */ content,
  /** @type {string=} */ needs,
) => ({ title, needs, text: content });

/** @type {Guide[]} */
export const GUIDES = [
  {
    paths: ['/'],
    title: 'Start page',
    intro: 'What needs your attention, and the newest things in the vault.',
    topics: [
      text(
        'Needs attention',
        'Shows what expires, renews or must be paid soon, and what is late. Press an entry to open it. It disappears when you enter the new date there.',
      ),
      text(
        'Reminders',
        'The bell at the top right counts what you should think of now. Press it for the list and to choose emails.',
      ),
      text(
        'Figures at the top',
        'Press a figure, such as "Documents", to open that page. You only see figures for pages you may open.',
      ),
      text(
        'Add something quickly',
        'The buttons beside the greeting lead straight to adding documents, photos or a person. Only people who may add things see them.',
      ),
      text(
        'Find your way',
        'All pages are in the menu: at the left on a computer, behind "Menu" at the bottom on a phone.',
      ),
      steps(
        'Change the colours',
        null,
        'Press "Theme" at the top right.',
        'Choose a colour, and light or dark.',
        'It changes at once, only on this device.',
      ),
      text(
        'Get help on any page',
        'Press "Guide" at the top right. It always explains the page you are on.',
      ),
    ],
  },
  {
    paths: ['/members', '/members/archived'],
    title: 'Family members',
    intro: 'Everyone in the family, with or without a login.',
    topics: [
      text(
        'Find someone',
        'Type a name or nickname in the search field. Press a card to open the profile.',
      ),
      steps(
        'Add a person',
        'members.manage',
        'Press "Add a person".',
        'Enter the full name. Everything else is optional.',
        'Press "Add person". You can then add a photo, phone numbers and addresses.',
      ),
      text(
        'Archived people',
        'Archiving hides someone from this list and deletes nothing. Open the archived list at the bottom to find them and bring them back.',
      ),
    ],
  },
  {
    paths: ['/members/:id'],
    title: 'Profile',
    intro: 'Everything about one person.',
    topics: [
      text(
        'Change details',
        'Press "Edit" to change the name, dates, photo, phone numbers, addresses and emergency contacts.',
        'members.manage',
      ),
      steps(
        'Connect relatives',
        'members.manage',
        'Under Family, press "Add relative".',
        'Choose the relationship and the person, then press "Save relative".',
        'Add only parents, children and spouses. Brothers and sisters appear by themselves when they share a parent.',
      ),
      steps(
        'Add to the timeline',
        'members.manage',
        'Under Timeline, press "Add event".',
        'Enter what happened and when, then press "Save event".',
      ),
      text(
        'Documents and photos of this person',
        'The buttons "Documents" and "Photos" show only what is connected to this person.',
      ),
      text(
        'Archive someone',
        '"Archive" hides the person from the list and deletes nothing. "Restore" brings them back.',
        'members.manage',
      ),
    ],
  },
  {
    paths: ['/members/new', '/members/:id/edit'],
    title: 'Add or change a person',
    topics: [
      text(
        'Details',
        'Only the full name is needed. Press "Add person" for someone new, or "Save details" for a change.',
      ),
      text('Photo', 'Use a JPEG, PNG or WebP picture. It is saved as soon as you choose it.'),
      text(
        'Phone numbers, addresses and emergency contacts',
        'You can add several of each. Every box is saved by its own button.',
      ),
      text(
        'ID and passport numbers',
        'Enter the expiry date too, and the start page will remind you.',
        'members.identity',
      ),
      text(
        'Connect a login',
        'Under "Login account", choose the account this person uses to log in, if they have one.',
        'users.view',
      ),
    ],
  },
  {
    paths: ['/tree'],
    title: 'Family tree',
    intro: 'Drawn from the relatives on the profiles. There is nothing to keep up to date here.',
    topics: [
      text(
        'Add or correct a relative',
        'Open the profile of the person and press "Add relative" there. The tree follows.',
        'members.manage',
      ),
      text(
        'See how people are related',
        'Choose a person in the field above the tree. Everyone then shows how they are related to that person.',
      ),
      text(
        'Move and zoom',
        'Drag or swipe to move. Use + and −, or "Fit" to see the whole tree. On a computer, Ctrl and the mouse wheel also zoom.',
      ),
      text('Hide a branch', 'Press the round button on a box to hide or show the descendants.'),
      steps(
        'Save the tree',
        null,
        'Hide the branches you do not want.',
        'Press "Save" and choose "As an image" or "As a PDF".',
      ),
    ],
  },
  {
    paths: ['/children', '/children/archived'],
    title: 'Children',
    intro: 'Growth, health, school and milestones of each child.',
    topics: [
      steps(
        'Add a child',
        'children.manage',
        'The child must be on the Family page first. Enter the date of birth there, because ages and charts need it.',
        'Choose the child in the "Family member" field.',
        'Press "Add child".',
      ),
      text('Open the records', 'Press the name of a child.'),
      text(
        'Archived children',
        'Archiving hides a child here and keeps all records. Adding the child again brings them back.',
      ),
    ],
  },
  {
    paths: ['/children/:id'],
    title: 'A child',
    intro: 'Birth details and milestones. The tabs lead to growth, health and school.',
    topics: [
      steps(
        'Add a milestone',
        'children.manage',
        'Press "Add milestone".',
        'Choose the kind and the date. The age is worked out for you.',
        'You can add a photo from the gallery in which the child is marked.',
      ),
      text(
        'Birth details',
        'Press "Edit birth" for time, place, weight and length.',
        'children.manage',
      ),
      text(
        'Archive',
        '"Archive" hides the child from the list. Nothing is deleted.',
        'children.manage',
      ),
      records('children.manage'),
    ],
  },
  {
    paths: ['/children/:id/growth'],
    title: 'Growth',
    topics: [
      steps(
        'Add a measurement',
        'children.manage',
        'Press "Add measurement".',
        'Enter the date and at least one of height, weight or head.',
      ),
      text(
        'Read the charts',
        'A chart appears once there are two values. Birth counts as the first. The app only shows the numbers and does not judge them: ask a doctor if you are unsure.',
      ),
      records('children.manage'),
    ],
  },
  {
    paths: ['/children/:id/health'],
    title: 'Health',
    intro: 'Only people with a special permission see this page.',
    topics: [
      steps(
        'Vaccinations',
        'children.manage',
        'Press "Add vaccination".',
        'For one that is planned, enter the due date and leave the given date empty. It appears on the start page.',
        'After the visit, press the pencil and enter the date it was given.',
      ),
      text(
        'Allergies and medicines',
        'Record what must be known in a hurry, such as an allergy and what it causes.',
      ),
      text(
        'Medical records and doctors',
        'Record visits and results, and how to reach the doctor. Store letters under Documents.',
      ),
      records('children.manage'),
    ],
  },
  {
    paths: ['/children/:id/school'],
    title: 'School',
    topics: [
      text('Schools', 'Press "Add school" for the school, class and teacher.', 'children.manage'),
      steps(
        'School fees',
        'children.manage',
        'Press "Add fee" and enter the amount and due date.',
        'It appears on the start page when it is due soon.',
        'After paying, press the pencil and enter the date it was paid.',
      ),
      records('children.manage'),
    ],
  },
  {
    paths: ['/children/:id/edit'],
    title: 'Birth details',
    topics: [
      text(
        'What to enter',
        'Everything is optional. Name and date of birth are changed in the family profile. The measurements here are the first point of the growth charts.',
      ),
    ],
  },
  {
    paths: ['/documents', '/documents/member/:id'],
    title: 'Documents',
    intro: 'Certificates, passports, policies and other papers.',
    topics: [
      steps(
        'Add documents',
        'documents.manage',
        'Press "Add documents".',
        'Choose one or several files and a category.',
        'Choose who can see them, then press "Save".',
      ),
      text(
        'Find a document',
        'Search titles, tags, file names and people, or choose a category. "Person", "Tag" and "Expiry" narrow the list further.',
      ),
      text(
        'Look without downloading',
        'Press the symbol of a document for a quick preview, or its title to open it.',
      ),
      text(
        'Trash',
        'Deleted documents wait in the trash until someone deletes them for good. The link is at the bottom.',
      ),
    ],
  },
  {
    paths: ['/documents/trash'],
    title: 'Trash',
    topics: [
      text('Bring a document back', 'Open it and press "Restore".', 'documents.manage'),
      text(
        'Delete for good',
        'Open it and press "Delete for good". This removes all versions and cannot be undone. Administrators can do this, and you can for your own private documents.',
        'documents.manage',
      ),
    ],
  },
  {
    paths: ['/documents/new', '/documents/:id/edit'],
    title: 'Add or change a document',
    topics: [
      text(
        'Files',
        'Drag files onto the field or press it to choose. On a phone you can also press "Take a photo", once for each page. PDF, pictures, text and office files work. If a file is already stored, the app asks before saving it again.',
      ),
      text(
        'Who can see it',
        'The whole family or only you. Identity, medical, financial and legal documents also need a special permission, even when shared.',
      ),
      text('Expiry date', 'Enter it for passports and similar papers. The start page reminds you.'),
      text(
        'Tags',
        'Short words to find things again, separated by commas. For example: school, 2026.',
      ),
    ],
  },
  {
    paths: ['/documents/:id'],
    title: 'A document',
    topics: [
      text('Download', 'Press "Download" to save the newest version on this device.'),
      steps(
        'Add a newer version',
        'documents.manage',
        'Under Versions, choose the "Newer file".',
        'Press "Add version". Older versions stay and can still be downloaded.',
      ),
      text(
        'Change details',
        'Press "Edit" for the title, category, dates and tags.',
        'documents.manage',
      ),
      text(
        'Remove it',
        '"Move to trash" hides it. It can be brought back from the trash.',
        'documents.manage',
      ),
    ],
  },
  {
    paths: ['/gallery', '/gallery/member/:id'],
    title: 'Photos and videos',
    intro: 'Newest first, by month.',
    topics: [
      steps(
        'Add photos',
        'gallery.manage',
        'Press "Add photos" and choose any number of files.',
        'Choose an album if you like, and who can see them.',
        'Press "Add".',
      ),
      text('Find a photo', 'Search, or filter by "Person", "Category", "Tag" or "Favourites".'),
      steps(
        'Change several at once',
        'gallery.manage',
        'Press "Select" and then each photo.',
        'Press "Add to album" or "Move to trash".',
        'Press "Stop selecting" when you are done.',
      ),
      text(
        'Slideshow',
        'Press "Slideshow" to show the photos of the current list, one after another. Escape closes it.',
      ),
      text('Albums', 'Press "Albums" to see or make collections.'),
    ],
  },
  {
    paths: ['/gallery/trash'],
    title: 'Trash',
    topics: [
      text('Bring something back', 'Open it and press "Restore".', 'gallery.manage'),
      text(
        'Delete for good',
        'Open it and press "Delete for good". This cannot be undone. Administrators can do this, and you can for your own private items.',
        'gallery.manage',
      ),
    ],
  },
  {
    paths: ['/gallery/new', '/gallery/albums/:id/add'],
    title: 'Add photos and videos',
    topics: [
      text(
        'Files',
        'On a phone you can also press "Take a photo". JPEG, PNG and WebP photos, and MP4, MOV and WebM videos. The largest size is written below the field.',
      ),
      text('Date', 'Taken from the photo itself. You can correct it later under "Edit".'),
      text(
        'Who can see them',
        'The whole family or only you. For a private album, only you is chosen for you.',
      ),
      text('Added twice?', 'A file that is already there is not stored again.'),
    ],
  },
  {
    paths: ['/gallery/:id'],
    title: 'A photo or video',
    topics: [
      text('Next and previous', 'Use the arrows on the picture or on the keyboard.'),
      text('Favourite', 'Press "Favourite". Everyone has their own favourites.'),
      text('Caption', 'Press the caption to change it right there.', 'gallery.manage'),
      text(
        'Date, people and tags',
        'Press "Edit". Marking people makes the photo appear on their profile.',
        'gallery.manage',
      ),
      text(
        'Keep a copy',
        '"Download original" saves the full file on this device. It can contain hidden data such as the place.',
      ),
      text('Remove it', '"Move to trash" hides it. It can be brought back.', 'gallery.manage'),
    ],
  },
  {
    paths: ['/gallery/:id/edit'],
    title: 'Edit details',
    topics: [
      text(
        'What to enter',
        'Everything here only helps to find the photo again. The picture itself does not change.',
      ),
      text('Tags', 'Short words, separated by commas.'),
    ],
  },
  {
    paths: ['/gallery/albums'],
    title: 'Albums',
    topics: [
      text(
        'Make an album',
        'Press "New album", give it a title and choose who can see it.',
        'gallery.manage',
      ),
      text('Open an album', 'Press its picture.'),
    ],
  },
  {
    paths: ['/gallery/albums/:id'],
    title: 'An album',
    topics: [
      text(
        'Add photos',
        'Press "Add photos" for new ones. To use photos that are already here, select them on the Photos page and press "Add to album".',
        'gallery.manage',
      ),
      text(
        'Take photos out',
        'Press "Select", choose them, then press "Take out of this album". They stay under Photos.',
        'gallery.manage',
      ),
      text(
        'Change or delete the album',
        'Press "Edit album". Deleting an album keeps its photos.',
        'gallery.manage',
      ),
      text('Slideshow', 'Press "Slideshow" to show the whole album.'),
    ],
  },
  {
    paths: ['/gallery/albums/new', '/gallery/albums/:id/edit'],
    title: 'Album details',
    topics: [
      text(
        'Who can see this album',
        'The whole family or only you. Each photo also keeps its own setting, which this does not change.',
      ),
      text('Delete', '"Delete album" removes only the album. The photos stay.'),
    ],
  },
  {
    paths: ['/insurance', '/insurance/ended'],
    title: 'Insurance',
    intro: 'All policies, what they cover and when they renew.',
    topics: [
      steps(
        'Add a policy',
        'insurance.manage',
        'Press "Add policy".',
        'Go through the steps: company, people, cover and dates, papers.',
        'Press "Add policy" at the end.',
      ),
      text(
        'Renewals',
        'A policy that expires or renews soon is marked here and on the start page.',
      ),
      text(
        'How totals are counted',
        'Premiums per year follow from how often you pay. Ended and expired policies are left out. If several people share a policy, its cover counts for each of them.',
      ),
      text(
        'Ended policies',
        'They are kept in their own list, because old claims may still matter.',
      ),
    ],
  },
  {
    paths: ['/insurance/:id'],
    title: 'A policy',
    topics: [
      text(
        'Payments',
        'Press "Add payment" after each payment, with a receipt number if you have one.',
        'insurance.manage',
      ),
      steps(
        'Claims',
        'insurance.manage',
        'Press "Add claim" and enter what it is for.',
        'Press the pencil later to change the status, for example when it is paid.',
      ),
      text('Renew', 'Press "Edit" and enter the new dates.', 'insurance.manage'),
      text(
        'End a policy',
        '"Mark as ended" moves it to the ended ones and stops reminders. "Make active again" takes it back.',
        'insurance.manage',
      ),
      records('insurance.manage'),
    ],
  },
  {
    paths: ['/insurance/new', '/insurance/:id/edit'],
    title: 'Add or change a policy',
    topics: [
      text(
        'What to enter',
        'Only the kind, the company and how often you pay are needed. You can add the rest later under "Edit".',
      ),
      text('Who is insured', 'Mark everyone the policy covers. It then appears on their profiles.'),
      text('Dates', 'The renewal or expiry date is used for reminders on the start page.'),
      text(
        'Documents',
        'Policies must be under Documents first, in the category Insurance. Then you can link them here.',
      ),
      text('Keep it safe', 'Never enter a card number, PIN or password.'),
    ],
  },
  {
    paths: ['/vehicles', '/vehicles/sold'],
    title: 'Vehicles',
    intro: 'Road tax, insurance and service of every vehicle.',
    topics: [
      steps(
        'Add a vehicle',
        'vehicles.manage',
        'Press "Add vehicle".',
        'Enter the registration number and brand. The rest can wait.',
        'Go through the steps and press "Add vehicle" at the end.',
      ),
      text(
        'Colours',
        'Green is in order, yellow is due soon, red is late. The words beside them say the same.',
      ),
      text(
        'Sold vehicles',
        'They are kept in their own list with their history, without reminders.',
      ),
    ],
  },
  {
    paths: ['/vehicles/:id'],
    title: 'A vehicle',
    topics: [
      text(
        'Road tax',
        'After each renewal, press "Add road tax" and enter the new date. The latest date counts.',
        'vehicles.manage',
      ),
      steps(
        'Service and repairs',
        'vehicles.manage',
        'Press "Add service or repair".',
        'Enter what was done, the mileage and the cost.',
        'For a service, enter when the next one is due: by date, by distance or both.',
      ),
      text('Mileage', 'The highest reading you entered is shown. It updates with each service.'),
      text(
        'Workshops',
        'Press "Add workshop" to keep the phone number and address.',
        'vehicles.manage',
      ),
      text('Loan', 'What is still to pay is an estimate: payments left times the monthly payment.'),
      text(
        'Sold it?',
        '"Mark as sold" stops the reminders and keeps the history.',
        'vehicles.manage',
      ),
      records('vehicles.manage'),
    ],
  },
  {
    paths: ['/vehicles/new', '/vehicles/:id/edit'],
    title: 'Add or change a vehicle',
    topics: [
      text(
        'What to enter',
        'Only the registration number, type and brand are needed. Road tax is added afterwards, on the page of the vehicle.',
      ),
      text(
        'Insurance policy',
        'Add the policy under Insurance first, as a vehicle policy. Then choose it here.',
      ),
      text('Next service', 'Used only until you record the first service.'),
    ],
  },
  {
    paths: ['/calendar', '/calendar/:month', '/calendar/year/:year', '/calendar/cancelled'],
    title: 'Calendar',
    intro: 'Events, birthdays, and what has to be renewed or paid.',
    topics: [
      text(
        'Look around',
        'Press a day to see only that day, and "Whole month" to go back. "Year" shows all months, with the days marked on which there is something.',
      ),
      text(
        'See less',
        'Choose "Events", "Birthdays" or "Renewals and payments" in the list above the month.',
      ),
      steps(
        'Add an event',
        'calendar.manage',
        'Press "Add event", or press a day and then "Add event on this day".',
        'Enter what and when, then press "Next".',
        'Choose whether it repeats and when to remind you.',
      ),
      text(
        'Birthdays and other dates',
        'They come from the pages of the family, documents, insurance, vehicles and so on. Press one to go there and change it. You only see those from pages you may open. Of payments and services only the next one is known.',
      ),
      text(
        'Cancelled events',
        'They are kept under "Cancelled events" and can take place after all.',
      ),
    ],
  },
  {
    paths: ['/calendar/events/:id'],
    title: 'An event',
    topics: [
      text(
        'Not taking place',
        'Press "Cancel event". It leaves the calendar, but nothing is deleted. A repeating event is cancelled on all days. To end it earlier, press "Edit" and enter the last day under "Repeats until".',
        'calendar.manage',
      ),
      text(
        'Who sees it',
        'Everyone who may see the calendar. "Only you see this" marks a private event, which even administrators cannot open. Medical appointments are hidden from viewers and children.',
      ),
    ],
  },
  {
    paths: ['/calendar/events/new', '/calendar/events/new/:date', '/calendar/events/:id/edit'],
    title: 'The form for an event',
    topics: [
      text(
        'What is needed',
        'Only "What" and "Date". Without a time it takes the whole day, and "Last day" is for journeys and the like.',
      ),
      text(
        'Repeating',
        'An event on the 31st takes place on the last day of shorter months. One day of a repeating event cannot be moved on its own: end it with "Repeats until" and add a new one.',
      ),
      text(
        'Wedding anniversaries',
        'Choose the kind "Anniversary", the day of the wedding, and "Every year". The calendar then counts the years.',
      ),
      text(
        'Private events',
        '"Only me" under "Who sees it" hides it from everyone else. Only the person who added an event can choose this.',
      ),
    ],
  },
  {
    paths: ['/reminders'],
    title: 'Reminders',
    intro: 'What you should think of now, from the calendar and all other pages.',
    topics: [
      text(
        'Done with one?',
        'Enter the new date where it belongs, and it disappears. "Hide" only removes it from your own list. It comes back when its date changes, or with "Show hidden ones".',
      ),
      text(
        'Choose how early',
        '"Renewals and payments" decides how long before a date you are reminded. Events have their own reminder, and birthdays appear a week before.',
      ),
      text(
        'Emails',
        'Choose every day or every Monday. They are sent in the morning and say only how many reminders there are, so nothing private leaves the app.',
      ),
      text(
        'Too many?',
        'Untick what you do not want under "Remind me of". It stays on the start page and in the calendar.',
      ),
    ],
  },
  {
    paths: ['/contacts', '/contacts/former'],
    title: 'Contacts',
    intro: 'People and places the family may need to reach.',
    topics: [
      steps(
        'Find someone',
        null,
        'Type a part of the name, company or number under "Search contacts".',
        'Or choose a group under "Show".',
        'Press the symbols to call, to write on WhatsApp or to send an email.',
      ),
      steps(
        'Add someone',
        'contacts.manage',
        'Press "Add contact".',
        'Choose the kind. It decides in which group the contact appears.',
        'Enter the WhatsApp number with its country code, such as +60.',
      ),
      text(
        'Contacts you did not add here',
        'Insurance agents, workshops, doctors and teachers are taken from the pages of the policy, vehicle or child. Press the name to go there and change them. You only see those from pages you may open.',
      ),
      text(
        'Emergency numbers',
        'Choose the kind "Emergency service" for an ambulance or the police. These numbers are also at the top of the page "Emergency".',
        'contacts.manage',
      ),
    ],
  },
  {
    paths: ['/contacts/:id'],
    title: 'A contact',
    topics: [
      text(
        'Favourites',
        '"Add to favourites" moves the contact to the top of the list, for everyone in the family.',
        'contacts.manage',
      ),
      text('WhatsApp', 'The number opens WhatsApp in a new window. Nothing else is sent to them.'),
      text(
        'No longer in touch?',
        '"No longer needed" moves it to the former contacts. Nothing is deleted.',
        'contacts.manage',
      ),
    ],
  },
  {
    paths: ['/contacts/new', '/contacts/:id/edit'],
    title: 'The form for a contact',
    topics: [
      text('What is needed', 'Only "Name" and "Kind". The rest can be added later.'),
      text('WhatsApp number', 'Start with + and the country code, or WhatsApp cannot find it.'),
      text('Never write down', 'Passwords, PINs or card numbers, also not under "Notes".'),
    ],
  },
  {
    paths: ['/emergency'],
    title: 'Emergency',
    intro: 'What a helper, a doctor or a hospital needs to know about each person.',
    topics: [
      text(
        'In an emergency',
        'Call for help first. Then press the name of the person to see allergies, conditions, medicines and who to call.',
      ),
      steps(
        'Prepare for a person',
        'emergency.manage',
        'Press "Set up" on the card of the person.',
        'Enter the hospital, the doctor and what to do first.',
        'Then add allergies, conditions and medicines on the next page.',
      ),
      text(
        '"Check again"',
        'Nobody has confirmed the information for a year. Medicines and phone numbers change, so look through it.',
      ),
      text(
        'Who sees this',
        'Administrators and adults, unless it was changed under "Accounts". The activity log shows who opened whose information and when. There are no public links or QR codes.',
      ),
    ],
  },
  {
    paths: ['/emergency/:id'],
    title: 'Emergency information of a person',
    topics: [
      steps(
        'Keep it up to date',
        'emergency.manage',
        'Press "Add allergy", "Add condition" or "Add medicine" for something new.',
        'Remove medicines that are no longer taken.',
        'Press "Still correct" when you have looked through everything.',
      ),
      text(
        'Blood group and emergency contacts',
        'They come from the family page of the person. Press "Blood group and emergency contacts" to change them there.',
      ),
      text(
        'Children and insurance',
        'Allergies, medicines and doctors of a child come from the Children page, and policies from Insurance. "Not complete" means that you may not see one of these.',
      ),
      text(
        'Nothing added yet',
        'It does not mean that there is no allergy or illness, only that nobody wrote it down.',
      ),
      text(
        'On paper',
        'The app needs the internet. Press "Print" for a copy at home or for a journey, and keep it safe.',
      ),
      records('emergency.manage'),
    ],
  },
  {
    paths: ['/emergency/new/:id', '/emergency/:id/edit'],
    title: 'The form for emergency information',
    topics: [
      text(
        'What is needed',
        'Only "Checked on". Fill in what you know and add the rest later. Allergies, conditions and medicines are added afterwards.',
      ),
      text('Medical card', 'The number a hospital asks for. Never enter a PIN.'),
      text(
        'Instructions',
        'Write them for someone who does not know the person, for example where the inhaler is.',
      ),
      text('Documents', 'Choose from the medical documents, for example a letter from a doctor.'),
    ],
  },
  {
    paths: ['/finances', '/finances/former'],
    title: 'Finances',
    intro: 'What the family owns, owes and pays every month, on one page.',
    topics: [
      text(
        'How it is counted',
        'Net worth is everything the family owns less everything it owes. Property, valuables, vehicles, their loans, bills and insurance are taken from their own pages, so do not enter them here again.',
      ),
      steps(
        'Add savings or an investment',
        'finances.manage',
        'Press "Add savings". It is also for gold, cash and retirement funds.',
        'Enter what was paid in.',
        'Add a balance now and then. The newest one counts.',
      ),
      text(
        'Add a loan',
        'Press "Add loan" for personal and education loans. Enter a housing or vehicle loan with the property or vehicle.',
        'finances.manage',
      ),
      steps(
        'Add something you pay regularly',
        'finances.manage',
        'Press "Add commitment", for example for lessons or support for parents.',
        'Enter the amount and how often it is paid.',
        'Enter the next payment date to be reminded.',
      ),
      text(
        'Words beside an amount',
        '"price paid" means that no newer value is known. "estimate" is worked out from the payments left, so the bank may say something else.',
      ),
      text(
        'Who sees this page',
        'Only administrators, unless one of them allows it for someone under "Accounts".',
      ),
    ],
  },
  {
    paths: ['/finances/savings/:id'],
    title: 'Savings or an investment',
    topics: [
      text(
        'Balance',
        'Press "Add balance" when you get a new statement or value. A chart appears after two different days.',
        'finances.manage',
      ),
      text('Gain', 'The newest balance less what was paid in. Change "Paid in" under "Edit".'),
      text('Matures', 'A date for a fixed deposit appears on the start page.'),
      text(
        'Closed it?',
        '"Closed or sold" moves it to the former ones. Nothing is deleted.',
        'finances.manage',
      ),
      records('finances.manage'),
    ],
  },
  {
    paths: ['/finances/loans/:id'],
    title: 'A loan',
    topics: [
      steps(
        'Record a payment',
        'finances.manage',
        'Press "Add payment".',
        'If you have a statement, enter "Still to pay after this". Then the total is exact and not an estimate.',
      ),
      text(
        'Still to pay',
        'The newest balance from a payment counts. Without one it is estimated from the payments left.',
      ),
      text(
        'Finished?',
        '"Paid off" moves it to the former ones. Nothing is deleted.',
        'finances.manage',
      ),
      records('finances.manage'),
    ],
  },
  {
    paths: ['/finances/commitments/:id'],
    title: 'A commitment',
    topics: [
      steps(
        'Record a payment',
        'finances.manage',
        'Press "Add payment".',
        'The following date is filled in under "Next payment on". Empty it if you want no reminder.',
      ),
      text(
        'Stopped paying?',
        '"No longer paid" moves it to the former ones. Nothing is deleted.',
        'finances.manage',
      ),
      records('finances.manage'),
    ],
  },
  {
    paths: [
      '/finances/savings/new',
      '/finances/savings/:id/edit',
      '/finances/loans/new',
      '/finances/loans/:id/edit',
      '/finances/commitments/new',
      '/finances/commitments/:id/edit',
    ],
    title: 'Add or change finances',
    topics: [
      text('Name', 'Choose one the family recognises, such as "Emergency savings".'),
      text(
        'Documents',
        'Statements and contracts must be under Documents first, in the category Financial.',
      ),
      text(
        'Keep it safe',
        'The app does not connect to a bank and needs no login for one. Never enter a PIN, a password, a card number or the 3 digits on the back of a card.',
      ),
    ],
  },
  {
    paths: ['/property', '/property/former'],
    title: 'Property',
    intro: 'Homes and land. Things in the home are under Inventory.',
    topics: [
      steps(
        'Add a property',
        'property.manage',
        'Press "Add property".',
        'Enter a name, the type and what it is used for.',
        'Go through owners, rent and loan. Leave empty what does not apply.',
      ),
      text(
        'How values are counted',
        'The newest valuation counts, or else the price paid. A home you rent from someone else is left out.',
      ),
      text('Former property', 'What you sold is kept in its own list. The link is at the bottom.'),
    ],
  },
  {
    paths: ['/property/:id'],
    title: 'A property',
    topics: [
      text(
        'Photos',
        'Press "Add photos" to take new ones or choose from the gallery. The first one appears in the list.',
        'property.manage',
      ),
      steps(
        'Bills and utilities',
        'property.manage',
        'Press "Add bill" and enter the usual amount and how often it is paid.',
        'Enter the next payment date to be reminded.',
        'After paying, press the pencil and enter the following date.',
      ),
      text(
        'Maintenance',
        'Press "Add work" to record repairs, their cost and who did them.',
        'property.manage',
      ),
      text(
        'Valuations',
        'Press "Add valuation" when you learn a new value. The page shows the difference from the price paid.',
        'property.manage',
      ),
      text('Owners, rent and loan', 'Press "Edit" to change them.', 'property.manage'),
      text(
        'Sold it?',
        '"No longer ours" moves it to the former ones. Nothing is deleted.',
        'property.manage',
      ),
      records('property.manage'),
    ],
  },
  {
    paths: ['/property/new', '/property/:id/edit'],
    title: 'Add or change a property',
    topics: [
      text(
        'Owners',
        'Mark the owners and enter their share in percent, if you know it. Together they cannot be more than 100%.',
      ),
      text(
        'Insurance policy',
        'Add the policy under Insurance first, as a home policy. Then choose it here.',
      ),
      text('Rent', 'Fill this in only if you rent it out, or rent it from someone.'),
      text(
        'Documents',
        'Deeds and contracts must be under Documents first, in the category Property.',
      ),
      text('Keep it safe', 'Never enter a PIN or password of the bank.'),
    ],
  },
  {
    paths: ['/inventory', '/inventory/former'],
    title: 'Inventory',
    intro: 'What is in the home, from the washing machine to the wedding ring.',
    topics: [
      steps(
        'Add something',
        'property.manage',
        'Press "Add thing" and enter a name and the kind.',
        'Choose the owner, the home it is in and the place.',
        'Enter the price, and when the warranty ends to be reminded.',
      ),
      text(
        'Find something',
        'Search by name, brand, serial number, owner or place, or choose a kind or a place.',
      ),
      text('Value', 'The newest valuation counts, or else the price paid.'),
      text(
        'Why keep a list?',
        'After a fire or theft the insurance asks what you had. Photos, receipts and serial numbers help.',
      ),
    ],
  },
  {
    paths: ['/inventory/warranties'],
    title: 'Warranties',
    intro: 'What can still be repaired or replaced for free. The next one to end is at the top.',
    topics: [
      text('Add a warranty', 'Open the thing, press "Edit" and enter "Warranty until".'),
      text(
        'Reminders',
        'A warranty appears in the reminders and on the start page before it ends. That is a good time to check whether everything still works.',
      ),
    ],
  },
  {
    paths: ['/inventory/:id'],
    title: 'A thing in the inventory',
    topics: [
      text(
        'Photos',
        'Press "Add photos". They help if you ever have to prove what you owned.',
        'property.manage',
      ),
      text(
        'Maintenance',
        'Press "Add work" to record repairs and services, their cost and who did them.',
        'property.manage',
      ),
      text(
        'Value',
        'Press "Add valuation" when the value changes, for example for gold.',
        'property.manage',
      ),
      text('Condition and warranty', 'Change them under "Edit".', 'property.manage'),
      text(
        'Gave it away?',
        '"No longer ours" moves it to the former ones. Nothing is deleted.',
        'property.manage',
      ),
      records('property.manage'),
    ],
  },
  {
    paths: ['/inventory/new', '/inventory/:id/edit'],
    title: 'Add or change a thing',
    topics: [
      text(
        'What to enter',
        'Only a name and the kind are needed. The serial number and seller help with a warranty claim.',
      ),
      text('Receipts', 'Add them under Documents first. Then link them here.'),
    ],
  },
  {
    paths: ['/subscriptions', '/subscriptions/former'],
    title: 'Subscriptions',
    intro: 'Streaming, software, memberships and what they cost together.',
    topics: [
      steps(
        'Add a subscription',
        'subscriptions.manage',
        'Press "Add subscription" and enter the service, the price and how often it is paid.',
        'Enter the next date under "Renews on". Later dates are worked out from it.',
      ),
      text(
        'Reminders',
        'Subscriptions that do not renew every month appear in the reminders and on the start page before they renew, so you can cancel in time.',
      ),
      text(
        'In the finances',
        'They count there every month. Do not enter the same one as a commitment, or it counts twice.',
      ),
    ],
  },
  {
    paths: ['/subscriptions/:id'],
    title: 'A subscription',
    topics: [
      text(
        'Cancelled it?',
        'Press "Edit" and enter the last day under "Cancelled, ends on". After that day it costs nothing here any more.',
        'subscriptions.manage',
      ),
      text(
        'Remove it from the list',
        '"No longer used" moves it to the former ones. Nothing is deleted.',
        'subscriptions.manage',
      ),
    ],
  },
  {
    paths: ['/subscriptions/new', '/subscriptions/:id/edit'],
    title: 'Add or change a subscription',
    topics: [
      text('Price', 'Enter what is paid each time. A yearly price is divided by 12 for you.'),
      text('Keep it safe', 'Never enter the password of the service or the number of a card.'),
    ],
  },
  {
    paths: ['/notes'],
    title: 'Notes',
    intro: 'Lists, plans, recipes and things to remember.',
    topics: [
      steps(
        'Write a note',
        'notes.manage',
        'Press "Add note" and enter a title and the text.',
        'Press "Next" and choose who sees it: the family or only you.',
      ),
      text(
        'Pinned notes',
        'They stay at the top for everyone who sees them, also on the start page.',
      ),
      text(
        'Find a note',
        'Search in the text, or choose a kind or tag. "My favourites" shows only those you marked.',
      ),
      text(
        'Private notes',
        'Nobody else can open them in the app, not even an administrator. They are not encrypted, so passwords do not belong here.',
      ),
    ],
  },
  {
    paths: ['/notes/trash'],
    title: 'Notes in the trash',
    topics: [
      text('Restore a note', 'Open it and press "Restore".', 'notes.manage'),
      text(
        'Delete a note',
        'Open it and press "Delete for good". This cannot be undone. Documents and photos linked to it stay.',
        'notes.manage',
      ),
    ],
  },
  {
    paths: ['/notes/:id'],
    title: 'A note',
    topics: [
      text(
        'Checklists',
        'Press a box to mark it as done. It is saved at once for everyone.',
        'notes.manage',
      ),
      text('Pin', '"Pin" keeps the note at the top for everyone who sees it.', 'notes.manage'),
      text('Favourites', '"Add to favourites" is only for you.'),
      text(
        'Photos and documents',
        'Press "Add photos" for photos. Documents are chosen under "Edit".',
        'notes.manage',
      ),
      text('Finished with it?', '"Move to trash" keeps it until it is deleted.', 'notes.manage'),
    ],
  },
  {
    paths: ['/notes/new', '/notes/:id/edit'],
    title: 'The form for a note',
    topics: [
      steps(
        'Format the text',
        null,
        'Mark some words and press "Bold" or "Italic". Press it again to take it away.',
        '"Heading", "List", "Numbers" and "Checklist" change the whole line.',
        'In a list, Enter begins the next item. Press Enter twice to end the list.',
      ),
      text(
        'Signs in the text',
        'Stars, dashes and brackets are the marks for this. "How it will look" shows the finished note.',
      ),
      text(
        'Who sees it',
        '"The family" includes viewers and children with an account. "Only me" can only be chosen by whoever wrote the note.',
      ),
      text('Keep it safe', 'Never write passwords, PINs or card numbers here.'),
    ],
  },
  {
    paths: ['/people'],
    title: 'Accounts',
    intro: 'Who can log in. People without a login belong on the Family page.',
    topics: [
      steps(
        'Invite someone',
        'users.manage',
        'Enter the email address and choose a role.',
        'Press "Invite" and share the link with that person.',
        'The link works once, for 7 days. "Withdraw" cancels it.',
      ),
      text(
        'Roles',
        'Family Admin manages almost everything. Adult Member adds and changes family information. Viewer looks but does not change. Child sees the least.',
      ),
      text(
        'Change an account',
        'Press a name to change the role, permissions or access.',
        'users.manage',
      ),
      text(
        'Family name',
        'Shown at the top of the pages. Press "Save name" after changing it.',
        'family.manage',
      ),
    ],
  },
  {
    paths: ['/people/:id'],
    title: 'An account',
    topics: [
      text(
        'Permissions',
        '"As role" follows the role. "Yes" or "No" makes an exception for this person. It counts at once.',
        'users.permissions',
      ),
      text('Role', 'Choose another role under Details and press "Save".', 'users.manage'),
      text(
        'Forgotten password',
        '"Send password reset" emails a link, if email is set up on the server.',
        'users.manage',
      ),
      text(
        'Lost phone or laptop',
        '"Log out everywhere" ends every login of this person.',
        'users.manage',
      ),
      text(
        'Stop access',
        '"Deactivate account" logs the person out and blocks new logins. Nothing is deleted, and you can activate it again.',
        'users.manage',
      ),
    ],
  },
  {
    paths: ['/activity'],
    title: 'Activity',
    topics: [
      text(
        'What you see',
        'Logins, failed logins and changes: who and when. It never shows contents, such as amounts or names in a document.',
      ),
      text('Look further back', 'Press "Show older" at the end of the list.'),
      text(
        'Something strange?',
        'If you see a login nobody recognises, open that account under Accounts, press "Log out everywhere", and have the password changed.',
      ),
    ],
  },
  {
    paths: ['/settings'],
    title: 'Settings',
    intro: 'These apply to everyone. Every box is saved by its own button.',
    topics: [
      text(
        'General',
        'Name, time zone, date format, currency and the normal appearance. Everyone can still choose their own colours.',
      ),
      text(
        'Logo',
        'Shown at the top and on the login page. It is saved as soon as you choose a picture.',
      ),
      text(
        'Modules',
        'Turn off what your family does not use. It disappears from the menu, and its information is kept until you turn it on again.',
      ),
      text('Uploads', 'The largest file and the document types people may add.'),
      text('Security', 'When people are logged out, and how short a password may be.'),
      text(
        'File storage and database',
        'Shows whether they work and how much space is left. "Test connection" checks the database again.',
      ),
    ],
  },
  {
    paths: ['/account'],
    title: 'My account',
    topics: [
      text(
        'Use it like an app',
        'Press "Install" under App on this device. On an iPhone, open the page in Safari, tap the Share button and choose Add to Home Screen.',
      ),
      text(
        'Without a connection',
        'The app opens, but shows no information: nothing private is kept on the device. It continues by itself when the connection is back.',
      ),
      text(
        'New version',
        'A message appears when one is ready. Save your work, then press "Update now".',
      ),
      text(
        'Username',
        'Choose a short name to log in with and press "Save username". Your email address keeps working too.',
      ),
      text(
        'Change your password',
        'Enter the current and the new password, then press "Change password". Your other devices are logged out.',
      ),
      steps(
        'Turn on two-step login',
        null,
        'Install an authenticator app on your phone.',
        'Enter your password and press "Turn on".',
        'Add the key to the app, enter the code it shows and press "Confirm".',
        'Save the recovery codes somewhere safe. Each works once if you lose your phone.',
      ),
      text(
        'Logged-in devices',
        'Press "Log out" beside a device you no longer use or do not recognise.',
      ),
    ],
  },
  {
    paths: ['/login'],
    title: 'Log in',
    topics: [
      text('Username or email', 'Both work. You choose or change your username under My account.'),
      text(
        'No account yet?',
        'Ask your family administrator for an invitation. You cannot register by yourself.',
      ),
      text(
        'Forgotten password',
        'Press "Forgot your password?". If no email arrives, ask your administrator.',
      ),
      text(
        'Asked for a code?',
        'Open the authenticator app on your phone. Without your phone, use one of your recovery codes.',
      ),
      text(
        'Too many attempts',
        'After several wrong passwords, logging in is blocked for a while. Wait and try again.',
      ),
    ],
  },
  {
    paths: ['/forgot', '/reset'],
    title: 'New password',
    topics: [
      steps(
        'Choose a new password',
        null,
        'Enter your username or email address and press "Send link".',
        'Open the link in the email within 30 minutes.',
        'Enter a new password and press "Save password". You are logged out on all devices.',
      ),
      text(
        'No email?',
        'Look in the spam folder. The email only comes if the address has an account and email is set up on the server. Otherwise ask your administrator.',
      ),
    ],
  },
  {
    paths: ['/invite'],
    title: 'Join the family',
    topics: [
      text(
        'Create your account',
        'Enter your name, choose a password and press "Create account". Then log in with your email address.',
      ),
      text('The link does not work?', 'It works once, for 7 days. Ask for a new invitation.'),
    ],
  },
  {
    paths: ['/status'],
    title: 'System status',
    topics: [
      text(
        'What it shows',
        'Whether the server, database and file storage work. If something is not available, tell the person who runs the server.',
      ),
    ],
  },
];

const UUID = /[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}/;

/**
 * The guide for an address, with what this person may do. The start page if unknown.
 * @param {string} address
 * @param {string[]} [permissions]
 * @returns {Guide}
 */
export function findGuide(address, permissions = []) {
  const path = address
    .replace(UUID, ':id')
    .replace(/\d{4}-\d{2}-\d{2}$/, ':date')
    .replace(/\d{4}-\d{2}$/, ':month')
    .replace(/\/\d{4}$/, '/:year');
  const { topics, ...guide } = GUIDES.find(({ paths }) => paths.includes(path)) ?? GUIDES[0];
  return { ...guide, topics: topics.filter(({ needs }) => !needs || permissions.includes(needs)) };
}
