import React, { useMemo } from 'react';
import { BarChart3, Download, Printer } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import {
  calculateFinancialSummary,
  formatTaka,
  generateCsvContent,
  getStatusLabelBn,
  toBengaliNumber,
} from '../../utils/logic';

export const AdminReportsPage: React.FC = () => {
  const { members, donations, expenses, events, bloodRequests, contactSettings } = useApp();

  const financial = useMemo(
    () => calculateFinancialSummary(donations, expenses),
    [donations, expenses]
  );

  const downloadCsv = (filename: string, csvText: string) => {
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportMembersCsv = () => {
    const csv = generateCsvContent(
      ['ক্রমিক', 'সদস্য আইডি', 'নাম', 'পদবী', 'কমিটি', 'রক্তের গ্রুপ', 'এলাকা', 'অবস্থা'],
      members.map((m) => [
        m.serialNo || '',
        m.memberIdCode,
        m.name,
        m.designation,
        m.committeeType,
        m.bloodGroup,
        m.area,
        getStatusLabelBn(m.status),
      ])
    );
    downloadCsv('saudas_members_report.csv', csv);
  };

  const handleExportDonationsCsv = () => {
    const verified = donations.filter((d) => d.status === 'approved');
    const csv = generateCsvContent(
      ['আইডি', 'দাতার নাম', 'পরিমাণ (টাকা)', 'মাধ্যম', 'TrxID', 'তারিখ', 'খাত', 'অবস্থা'],
      verified.map((d) => [
        d.id,
        d.isAnonymous ? 'গোপনীয় দাতা' : d.donorName,
        d.amount,
        d.paymentMethod,
        d.transactionId,
        d.paymentDate,
        d.purpose,
        getStatusLabelBn(d.status),
      ])
    );
    downloadCsv('saudas_verified_donations.csv', csv);
  };

  const handleExportExpensesCsv = () => {
    const csv = generateCsvContent(
      ['আইডি', 'শিরোনাম', 'বিভাগ', 'পরিমাণ (টাকা)', 'তারিখ', 'অবস্থা'],
      expenses.map((e) => [
        e.id,
        e.title,
        e.category,
        e.amount,
        e.date,
        getStatusLabelBn(e.approvalStatus),
      ])
    );
    downloadCsv('saudas_expenses_report.csv', csv);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">আর্থিক ও সাংগঠনিক রিপোর্ট (CSV ও PDF)</h1>
          <p className="text-xs text-slate-500">
            সদস্য তালিকা, যাচাইকৃত অনুদান ও ব্যয়ের পূর্ণাঙ্গ এক্সপোর্ট এবং প্রিন্ট-রেডি অডিট স্টেটমেন্ট।
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
        >
          <Printer className="w-4 h-4 text-emerald-400" />
          <span>প্রিন্ট / PDF সংরক্ষণ</span>
        </button>
      </div>

      {/* Export Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 no-print">
        <button
          type="button"
          onClick={handleExportMembersCsv}
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer text-left transition"
        >
          <div>
            <p className="text-sm font-bold text-slate-900">সদস্য তালিকা CSV</p>
            <p className="text-xs text-slate-500">{toBengaliNumber(members.length)} জন সদস্যের রেকর্ড</p>
          </div>
          <Download className="w-5 h-5 text-emerald-700 shrink-0" />
        </button>

        <button
          type="button"
          onClick={handleExportDonationsCsv}
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer text-left transition"
        >
          <div>
            <p className="text-sm font-bold text-slate-900">যাচাইকৃত অনুদান CSV</p>
            <p className="text-xs text-slate-500">{toBengaliNumber(financial.approvedDonationsCount)}টি অনুমোদিত লেনদেন</p>
          </div>
          <Download className="w-5 h-5 text-emerald-700 shrink-0" />
        </button>

        <button
          type="button"
          onClick={handleExportExpensesCsv}
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer text-left transition"
        >
          <div>
            <p className="text-sm font-bold text-slate-900">ব্যয়ের হিসাব CSV</p>
            <p className="text-xs text-slate-500">{toBengaliNumber(expenses.length)}টি ব্যয় ভাউচার</p>
          </div>
          <Download className="w-5 h-5 text-emerald-700 shrink-0" />
        </button>
      </div>

      {/* Printable Ledger Summary */}
      <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-emerald-700" />
              <span>{contactSettings.orgNameBn} — আর্থিক স্থিতি বিবরণী</span>
            </h2>
            <p className="text-xs text-slate-500">{contactSettings.centralOfficeAddress}</p>
          </div>
          <span className="text-xs text-slate-500">সেশন: ২০২৬-২০২৭ খ্রি.</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
            <p className="text-xs text-slate-500">মোট যাচাইকৃত অনুদান</p>
            <p className="text-xl font-bold text-emerald-800 mt-1 tabular-nums">
              {formatTaka(financial.totalVerifiedDonations)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4">
            <p className="text-xs text-slate-500">মোট অনুমোদিত ব্যয়</p>
            <p className="text-xl font-bold text-rose-700 mt-1 tabular-nums">
              {formatTaka(financial.totalApprovedExpenses)}
            </p>
          </div>
          <div className="bg-emerald-900 text-white rounded-2xl p-4">
            <p className="text-xs text-emerald-200">বর্তমান নিট তহবিল স্থিতি</p>
            <p className="text-xl font-bold text-amber-300 mt-1 tabular-nums">
              {formatTaka(financial.currentFundBalance)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 text-xs">
          <div className="border border-slate-200 rounded-xl p-3">
            <span className="text-slate-500 block">মোট সক্রিয় সদস্য</span>
            <strong className="text-base text-slate-900 tabular-nums">
              {toBengaliNumber(members.filter((m) => m.status === 'approved').length)} জন
            </strong>
          </div>
          <div className="border border-slate-200 rounded-xl p-3">
            <span className="text-slate-500 block">প্রকাশিত ইভেন্ট</span>
            <strong className="text-base text-slate-900 tabular-nums">
              {toBengaliNumber(events.filter((e) => e.published).length)} টি
            </strong>
          </div>
          <div className="border border-slate-200 rounded-xl p-3">
            <span className="text-slate-500 block">সম্পন্ন রক্তদান অনুরোধ</span>
            <strong className="text-base text-slate-900 tabular-nums">
              {toBengaliNumber(bloodRequests.filter((b) => b.status === 'fulfilled').length)} টি
            </strong>
          </div>
          <div className="border border-slate-200 rounded-xl p-3">
            <span className="text-slate-500 block">অপেক্ষমাণ অনুদান যাচাই</span>
            <strong className="text-base text-amber-700 tabular-nums">
              {toBengaliNumber(financial.pendingDonationsCount)} টি
            </strong>
          </div>
        </div>
      </div>
    </div>
  );
};
