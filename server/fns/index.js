// All backend functions, by the name the website calls
import activatePrisometer from './activatePrisometer.js';
import adminApproveRejectSeller from './adminApproveRejectSeller.js';
import adminUpdateUser from './adminUpdateUser.js';
import bulkUploadItems from './bulkUploadItems.js';
import bulkUploadPhotos from './bulkUploadPhotos.js';
import checkPriceAlerts from './checkPriceAlerts.js';
import checkPrisometerConvergence from './checkPrisometerConvergence.js';
import decideOffer from './decideOffer.js';
import deleteItems from './deleteItems.js';
import invoiceAction from './invoiceAction.js';
import makeItMine from './makeItMine.js';
import placeBid from './placeBid.js';
import publishItems from './publishItems.js';
import removeBid from './removeBid.js';
import retractBid from './retractBid.js';
import resendDeclinedEmail from './resendDeclinedEmail.js';
import resendWelcomeEmail from './resendWelcomeEmail.js';
import retryMyFees from './retryMyFees.js';
import submitSellerApplication from './submitSellerApplication.js';

export const FUNCTIONS = { activatePrisometer, adminApproveRejectSeller, adminUpdateUser, bulkUploadItems, bulkUploadPhotos, checkPriceAlerts, checkPrisometerConvergence, decideOffer, deleteItems, invoiceAction, makeItMine, placeBid, publishItems, removeBid, retractBid, resendDeclinedEmail, resendWelcomeEmail, retryMyFees, submitSellerApplication };
