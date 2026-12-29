import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { CvPage } from './CvPage';
import { HomePage } from './HomePage';
import { Layout } from './Layout';
import { MatchesPage } from './MatchesPage';
import { NotFoundPage } from './NotFoundPage';
import { OfferPage } from './OfferPage';
import { OffersPage } from './OffersPage';

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/cv', element: <CvPage /> },
      { path: '/matches', element: <MatchesPage /> },
      { path: '/offers', element: <OffersPage /> },
      { path: '/offers/:id', element: <OfferPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
