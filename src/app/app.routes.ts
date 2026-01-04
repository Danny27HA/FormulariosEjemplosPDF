import { Routes } from '@angular/router';
import { Form } from './pages/form/form';
import { Preview } from './pages/preview/preview';

export const routes: Routes = [
  { path: '', component: Form },
  { path: 'preview', component: Preview },
  { path: '**', redirectTo: '' },
];