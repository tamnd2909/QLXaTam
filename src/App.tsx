import { ErpProvider, useErp } from './context/ErpContext';
import { MachiningPage } from './pages/MachiningPage';
import { MasterDataPage } from './pages/MasterDataPage';
import { PlanPage } from './pages/PlanPage';
import { SchedulingPage } from './pages/SchedulingPage';
import { BlankIssuePage, WarehousePage } from './pages/WarehousePage';

function ErpRouter() {
  const { activeMenu } = useErp();

  switch (activeMenu) {
    case 'ke-hoach':
      return <PlanPage />;
    case 'kho':
      return <WarehousePage />;
    case 'cap-phoi':
      return <BlankIssuePage />;
    case 'phan-bo':
      return <SchedulingPage />;
    case 'gia-cong':
      return <MachiningPage />;
    case 'danh-muc':
      return <MasterDataPage />;
    default:
      return <PlanPage />;
  }
}

export default function App() {
  return (
    <ErpProvider>
      <ErpRouter />
    </ErpProvider>
  );
}
