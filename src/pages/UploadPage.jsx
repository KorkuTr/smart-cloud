import Upload from '../components/Upload';

function UploadPage() {
  return (
    <div className="p-6 md:p-12">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-100">Dosya Yükleme Merkezi </h1>
          <p className="text-slate-400 mt-2">Sürükle bırak özelliğiyle dosyalarınızı buluta aktarın.</p>
        </div>
        
        <Upload />
      </div>
    </div>
  );
}

export default UploadPage;