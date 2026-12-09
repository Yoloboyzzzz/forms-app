import en from '../../src/i18n/locales/en.json';
import { testIdFor, testIds } from '../../src/constants/testIds';
import { addQuestion, assignOpenFormTo, createForm, lastQuestionId, loginAsAdmin, publishOpenForm } from '../support/formFlows';

// Needs the admin and user accounts from cypress.env.json.

function signOut(tab: string): void {
  cy.getByTestId(tab).click();
  cy.getByTestId(testIds.profile.logoutButton).click();
  cy.getByTestId(testIds.login.screen).should('exist');
}

function openAssignedForm(title: string): void {
  cy.contains('[data-testid^="assignment-card-"]', title).click();
  cy.getByTestId(testIds.fill.screen).should('exist');
}

/** Adds a question of this type, titles it and returns its id. */
function addTitled(type: string, title: string): Cypress.Chainable<string> {
  addQuestion(type);
  return lastQuestionId().then((questionId) => {
    cy.getByTestId(testIdFor.questionTitleInput(questionId)).clear().type(title);
    return cy.wrap(questionId);
  });
}

describe('Rating, time, grids and file upload', () => {
  it('edits the settings of the new question types', () => {
    createForm().then(() => {
      addTitled('rating', 'Rate us').then((ratingId) => {
        cy.getByTestId(testIdFor.setting(ratingId, 'rating-max')).should('exist');
        cy.getByTestId(testIdFor.setting(ratingId, 'rating-icon')).should('exist');
      });

      addTitled('multiple_choice_grid', 'Grid').then((gridId) => {
        cy.getByTestId(testIdFor.gridAdd(gridId, 'row')).click();
        cy.get(`[data-testid^="question-${gridId}-row-"][data-testid$="-remove-button"]`).should('have.length', 2);
        cy.getByTestId(testIdFor.setting(gridId, 'each-row')).should('exist');
      });

      addTitled('file_upload', 'CV').then((uploadId) => {
        cy.getByTestId(testIdFor.setting(uploadId, 'allowed-types')).type('.pdf');
        cy.getByTestId(testIdFor.setting(uploadId, 'max-files')).should('exist');
        cy.getByTestId(testIdFor.setting(uploadId, 'max-size')).should('exist');
      });
    });
  });

  it('fills in a rating, a time and two grids, and shows them in the summary', () => {
    createForm().then((title) => {
      const ids: Record<string, string> = {};
      addTitled('rating', 'Rate us').then((id) => (ids.rating = id));
      addTitled('time', 'Arrival time').then((id) => (ids.time = id));
      addTitled('multiple_choice_grid', 'Pick per row').then((id) => (ids.single = id));
      addTitled('checkbox_grid', 'Tick per row').then((id) => (ids.multi = id));
      cy.getByTestId(testIds.editor.saveIndicator).should('contain.text', en.editor.saved);

      // the ids are filled in while the commands above run, so read them lazily
      cy.then(() => {
        publishOpenForm();
        assignOpenFormTo('userEmail');
        signOut(testIds.tabs.adminProfile);

        cy.login(Cypress.env('userEmail'), Cypress.env('userPassword'));
        openAssignedForm(title);
        cy.getByTestId(testIdFor.questionRatingValue(ids.rating, 4)).click();
        cy.getByTestId(testIdFor.questionInput(ids.time)).type('14:30');
        cy.get(`[data-testid^="question-${ids.single}-grid-"]`).first().click();
        cy.get(`[data-testid^="question-${ids.multi}-grid-"]`).eq(0).click();
        cy.get(`[data-testid^="question-${ids.multi}-grid-"]`).eq(1).click();

        cy.getByTestId(testIds.fill.saveIndicator).should('contain.text', en.fill.saved);
        cy.reload();
        cy.getByTestId(testIdFor.questionInput(ids.time)).should('have.value', '14:30');

        cy.getByTestId(testIds.fill.submitButton).click();
        cy.getByTestId(`${testIds.fill.confirmDialog}-confirm`).click();
        cy.getByTestId(testIds.done.screen).should('exist');
        signOut(testIds.tabs.userProfile);

        loginAsAdmin();
        cy.contains('[data-testid^="form-card-"]', title).click();
        cy.getByTestId(testIds.editorActions.responses).click();
        cy.getByTestId(testIdFor.summary(ids.rating)).should('contain.text', 'Average: 4.0');
        cy.getByTestId(testIdFor.summary(ids.time)).should('contain.text', '14:30');
        cy.getByTestId(testIdFor.summary(ids.single)).should('contain.text', '1 answers');
        cy.getByTestId(testIdFor.summary(ids.multi)).should('contain.text', '1 answers');

        cy.getByTestId(testIds.responses.tabList).click();
        cy.getByTestId(testIdFor.responseFilter('draft')).click();
        cy.getByTestId(testIds.responses.filterEmpty).should('exist');
        cy.getByTestId(testIdFor.responseFilter('submitted')).click();
        cy.get('[data-testid^="response-row-"]').should('have.length', 1);
      });
    });
  });
});
