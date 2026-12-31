import { authRoutes } from "./clerk";
import { routes } from "./navigation";

/**
 * The short guide at the top of each page ("How this page works"). Written for somebody who is here
 * for the first time: what the page is for in one sentence, at most three steps, and one thing worth
 * knowing. Buttons are named as they are on the page. Loaded when somebody opens a guide.
 */
export type PageGuide = { about: string; steps: readonly string[]; tip?: string };

export const pageGuides: Readonly<Record<string, PageGuide>> = {
  // ---- buyers
  [routes.home]: {
    about: "Find what a new car really costs near you, and who sells it for less.",
    steps: [
      "Say where you are: road tax and showrooms are different in every place.",
      "Choose a brand or a budget, or type a car, and press “Show cars”.",
      "Open a car to see its fair price and the showrooms that sell it.",
    ],
    tip: "You can look at everything without an account.",
  },
  [routes.cars]: {
    about: "Every car with a checked price near you, the lowest price first.",
    steps: [
      "Narrow the list by brand, fuel or price, and choose the order under “Sort by”.",
      "Tick “Compare” under up to three cars, then press “Compare these cars”.",
      "Open a car to see who sells it.",
    ],
    tip: "The price is on the road: tax, registration and insurance are already in it.",
  },
  "/cars/[id]": {
    about: "One car: its fair price here, who sells it, and what the price is made of.",
    steps: [
      "Look at the photos: “Exterior”, “Interior”, and “360°” where there is one.",
      "Press “Buy this car” for the ways to buy it: an offer, a showroom, or a test drive.",
      "Further down, compare each showroom’s price with the fair one.",
    ],
  },
  [routes.compareCars]: {
    about: "Up to three cars side by side, of any brand.",
    steps: [
      "Choose a car, then “Add a car” for the next one.",
      "Look for yellow: it marks the better figure in a row.",
      "Press “Share” to send the comparison to your family.",
    ],
    tip: "“Not known yet” means we haven’t checked that detail. We never guess.",
  },
  [routes.showrooms]: {
    about: "Showrooms of every brand near you, nearest first.",
    steps: [
      "Choose a brand, or press “Open now” for those you can visit at once.",
      "Press “Map” to see where they are.",
      "Press “Call” or “Directions”, or “See prices” for its price for each car.",
    ],
  },
  "/showrooms/[id]": {
    about: "One showroom: how to reach it, and what it charges for each car.",
    steps: [
      "Compare each price with the fair price, written under it.",
      "Press “Contact this showroom” to ask about a car. You need to sign in for that.",
      "Press “Compare brands” to put a car from here next to another one.",
    ],
  },
  [routes.myPurchase]: {
    about: "Where you are in buying your car, and what to do next.",
    steps: [
      "Follow the road: the yellow stone is your next stop.",
      "Press “Ask for offers” to let several showrooms compete.",
      "Paid at the showroom? Press “I bought this car”.",
    ],
  },
  [routes.location]: {
    about: "Where you are buying. Prices, road tax and showrooms are for this place.",
    steps: [
      "Press “Use my current location”, or choose your state.",
      "Type your city, area or pincode, and pick it from the list.",
    ],
    tip: "You can change it at any time from the top of the page.",
  },
  [routes.calculator]: {
    about: "Shows what a car should cost on the road in your area.",
    steps: [
      "Choose the car and the showroom’s pincode.",
      "Say who is buying, and whether you pay cash or take a loan.",
      "Press “Calculate fair price”.",
    ],
    tip: "Insurance is a range, because every insurer has its own price.",
  },
  [routes.quoteChecker]: {
    about: "Finds the charges in a dealer’s quote that are above fair, or that you can refuse.",
    steps: [
      "Choose the same car and buyer as on the quote.",
      "Copy in each amount from the dealer’s paper.",
      "Read the result, then save the quote or get your negotiation pack.",
    ],
    tip: "Ask the dealer for a proforma with every charge on its own line.",
  },
  [routes.compare]: {
    about: "Shows what the same car costs at showrooms near you.",
    steps: [
      "Choose your car, pincode and distance.",
      "Open “View price details” to see every charge.",
      "Press “Contact this showroom” when you like one.",
    ],
    tip: "“Verified” is a real quote with its date. An estimate is only a guide.",
  },
  [routes.market]: {
    about: "Shows how prices have moved, month by month.",
    steps: [
      "Choose the city and the car.",
      "Choose what to see, for example quotes or prices paid.",
      "Read the line, or the table under it.",
    ],
    tip: "“Not enough data” means that too few dealers are behind the figure to show it.",
  },
  [routes.negotiationPack]: {
    about: "Your target price and what to say, on one page to take to the showroom.",
    steps: [
      "Check your quote first: the pack is made from it.",
      "Read the lines to question.",
      "Print it, or share it on WhatsApp.",
    ],
  },
  [routes.quoteRequests]: {
    about: "Showrooms send you their best price, without knowing who you are.",
    steps: [
      "Choose the car and up to five showrooms.",
      "Wait for their prices until the time you set.",
      "Compare them and press “Choose this price” on the best one.",
    ],
    tip: "Only the showroom you choose gets your name and number.",
  },
  [routes.testDrives]: {
    about: "Book a time to drive a car at a showroom near you.",
    steps: [
      "Choose the car and your pincode.",
      "Pick a free time and leave your name and number.",
      "Can’t make it? Take another time, or cancel it here.",
    ],
  },
  [routes.savedQuotes]: {
    about: "Keeps your dealers’ quotes together. Only you can see them.",
    steps: [
      "Check a quote, then press “Save quote” under the result.",
      "Open one to check it again, or to save a new version after talking.",
      "Tick two to four to compare them.",
    ],
  },
  [routes.quoteComparison]: {
    about: "Puts your saved quotes side by side, charge by charge.",
    steps: [
      "Tick two to four quotes on “Saved quotes” and press Compare.",
      "Look for charges that only one dealer asks for.",
      "Check what a quote leaves out before you call it cheap.",
    ],
    tip: "Only complete, valid quotes for the same purchase get a rank.",
  },
  [routes.purchases]: {
    about: "Tell us what you really paid, and help the next buyer.",
    steps: [
      "Open the quote you accepted and press “I bought this car”.",
      "Change the amounts that are different on the invoice.",
      "Send it. We check it before it counts.",
    ],
    tip: "It is shown without your name, and you can take it back at any time.",
  },
  [routes.wishlist]: {
    about: "The cars you are thinking about, with their latest price near you.",
    steps: [
      "Press “Add to shortlist” under a fair price or on Showrooms.",
      "Turn alerts on for the cars you care about.",
      "We tell you when a showroom near you quotes less.",
    ],
  },
  [routes.budget]: {
    about: "Finds the cars you can afford with tax, registration and insurance included.",
    steps: [
      "Enter the most you want to pay in total.",
      "Set your pincode, and how you buy.",
      "Open a car to see its full price.",
    ],
  },
  [routes.costs]: {
    about: "Shows what a car costs each month, and over five years.",
    steps: [
      "Fill in the loan as your bank offers it.",
      "Fill in fuel, insurance and servicing.",
      "Read the monthly payment and the five-year total.",
    ],
    tip: "The figures already there are examples. Put in your own.",
  },
  [routes.priceReports]: {
    about: "Amounts you told us are wrong, and our answer.",
    steps: [
      "Press “Is one of our amounts wrong?” where you see the amount.",
      "Tell us what it should be, and how you know.",
      "Come back here for the answer.",
    ],
  },
  [routes.howWeCalculate]: {
    about: "Explains where every amount in a fair price comes from.",
    steps: [
      "Must pay: set by the government or the manufacturer.",
      "Shop around: you may buy it elsewhere, like insurance.",
      "Refuse: you don’t need it to register the car.",
    ],
  },
  [routes.notifications]: {
    about: "News about your enquiries, offers, test drives and price alerts.",
    steps: ["Open one to go to the page it is about.", "Choose what we tell you in Settings."],
  },
  [routes.settings]: {
    about: "Your profile, sign-in, alerts and data, in one place.",
    steps: [
      "Set your pincode and buying preferences: the calculator starts from them.",
      "Choose what we tell you about.",
      "Download your data, or delete your account, under “Privacy and data”.",
    ],
  },

  // ---- dealers
  [routes.dealer]: {
    about: "Where dealers start, and see how their showrooms are doing.",
    steps: [
      "Apply with your GST number and papers. We check them.",
      "Add your showrooms, then invite your people.",
      "Answer price requests, enquiries and test drives.",
    ],
    tip: "Work for a showroom? Ask its owner for a code and enter it here.",
  },
  [routes.dealerRequests]: {
    about: "Buyers who ask for your best price.",
    steps: [
      "Open a request and fill in every charge.",
      "Say until when the price stands, and send it.",
      "You get the buyer’s name and number if they choose you.",
    ],
    tip: "Only this buyer sees the price. It isn’t shown on the Showrooms page.",
  },
  [routes.dealerLeads]: {
    about: "Buyers who agreed that you contact them.",
    steps: [
      "Open the number and call them.",
      "Mark what happened, so that nobody calls twice.",
      "Give an enquiry to somebody in your team if you like.",
    ],
    tip: "Each look at a number is kept with your name.",
  },
  [routes.dealerAppointments]: {
    about: "Your demo cars, and the times buyers can book.",
    steps: [
      "Add the cars that buyers can drive.",
      "Put up free times for each car.",
      "After the drive, mark what happened.",
    ],
  },
  [routes.dealerInventory]: {
    about: "Tells buyers what you can deliver, and how soon.",
    steps: [
      "Count your cars and enter the number for each.",
      "None left? Enter the waiting time.",
      "Do it again at least once a week.",
    ],
    tip: "Buyers see “in stock” or a waiting time, never the number.",
  },
  [routes.dealerTeam]: {
    about: "Who can work at this branch, and what they may do.",
    steps: [
      "Make a code for a new person and give it to them.",
      "They sign in with their own account and enter it under “For dealers”.",
      "Take somebody off here when they leave.",
    ],
    tip: "Managers run the branch. Agents see only what is given to them.",
  },

  // ---- staff
  [routes.adminHome]: {
    about: "What needs your attention today.",
    steps: [
      "Look here first, every working day.",
      "Open a card to go to the page where you fix it.",
      "Start with buyers who are waiting.",
    ],
  },
  [routes.adminPrices]: {
    about: "The manufacturers’ prices that every fair price starts from.",
    steps: [
      "Choose the car and state, and enter the price and its source.",
      "Set the day it starts. The old price ends the day before.",
      "Many at once? Upload a CSV file and check it before you save.",
    ],
    tip: "A wrong price is corrected or withdrawn, never deleted.",
  },
  [routes.adminOffers]: {
    about: "Quotes from showrooms, for buyers to compare.",
    steps: [
      "Enter every line of the showroom’s proforma.",
      "Somebody else compares it with the paper and approves it.",
      "Only then buyers see it.",
    ],
    tip: "Old quotes are hidden by themselves. Collect new ones in time.",
  },
  [routes.adminCatalogue]: {
    about: "The showrooms buyers compare, and the cars we price.",
    steps: [
      "Add the pincode on Areas first.",
      "Add the showroom, or the car. “Edit” at a car also takes its photos and 360° view.",
      "Then publish the car’s price and record the showroom’s quotes.",
    ],
    tip: "Enquiries go only to an email address or WhatsApp number that was confirmed.",
  },
  [routes.adminEnquiries]: {
    about: "Buyers who want a showroom to contact them.",
    steps: [
      "Take the oldest one first.",
      "Send it to the showroom, then press “Mark passed to showroom”.",
      "Close it when it is done.",
    ],
    tip: "Show a number only when you need it: each look is logged.",
  },
  [routes.adminDealers]: {
    about: "Dealers who want to work with us, and their showrooms.",
    steps: [
      "Read their papers, and look up the GST number on the GST portal.",
      "Ring the showroom on a number you found yourself.",
      "Approve and write how you checked, or reject and say why.",
    ],
    tip: "An approved dealer gets buyers’ names and numbers, so take your time.",
  },
  [routes.adminPriceReports]: {
    about: "Amounts that buyers say are wrong.",
    steps: [
      "Look up the right amount.",
      "Fix the price or the quote first.",
      "Then answer. The buyer reads what you write.",
    ],
  },
  [routes.adminMarket]: {
    about: "Prices far from the usual one. Some are right, some are typing errors.",
    steps: [
      "Compare the price with its proforma or invoice.",
      "Press “It is right” if they agree.",
      "Press “Leave it out” if it is a mistake, and say why.",
    ],
    tip: "The price itself doesn’t change here.",
  },
  [routes.adminPurchases]: {
    about: "What buyers say they paid. It counts only once you approve it.",
    steps: [
      "Open the invoice and compare every amount.",
      "Enter the number and the date on the invoice.",
      "Approve it, or reject it and say why.",
    ],
  },
  [routes.adminAreas]: {
    about: "The places where we have prices.",
    steps: [
      "Add the RTO first: it decides the road tax.",
      "Then open its pincodes.",
      "Set the RTO’s city, so that price trends add up.",
    ],
  },
  [routes.adminRules]: {
    about: "The road tax, fees and insurance range behind every fair price.",
    steps: [
      "Compare each rule with the official order and mark it as checked.",
      "To change one, enter the new rate, its first day and its source.",
      "Press “See what changes” before you save.",
    ],
    tip: "Look at what ends soon: without a next rule, prices stop.",
  },
  [routes.adminTeam]: {
    about: "Who can use the admin tools, and which ones.",
    steps: [
      "Ask the person to sign up first.",
      "Add their email and choose a role.",
      "Take the role away when they leave.",
    ],
  },
  [routes.adminActivity]: {
    about: "Who changed what, and when.",
    steps: ["The newest change is on top.", "Press “Load older changes” to go back."],
    tip: "Nothing here can be changed or removed.",
  },

  // ---- before signing in
  [authRoutes.signIn]: {
    about: "Your account keeps your quotes and shortlist, on every device.",
    steps: ["Use the email or Google account you signed up with.", "New here? Create an account."],
  },
  [authRoutes.signUp]: {
    about: "An account keeps your quotes and shortlist, on every device.",
    steps: ["Enter your email, or use Google.", "Confirm it, and you can start."],
    tip: "A showroom gets your name and number only when you agree to it.",
  },
};
