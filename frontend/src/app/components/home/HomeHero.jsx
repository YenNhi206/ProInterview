import React from "react";
import { Link } from "react-router";
import { ArrowRight, CheckCircle2, GraduationCap } from "lucide-react";
import InterviewPreview from "./InterviewPreview";
import { Button } from "../ui/button";

export function HomeHero() {
  return (
    <section id="home-hero-section" className="home-hero-section home-product-hero">
      <div className="home-product-hero-copy">
        <div className="home-product-hero-badge">
          <GraduationCap size={17} aria-hidden="true" />
          Nền tảng dành cho sinh viên IT
        </div>
        <h1>
          <span>Chuẩn bị <span className="home-hero-spark-anchor">vững vàng.
            <svg className="home-hero-spark" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
              <path d="M9 27 4 15" pathLength="1" />
              <path d="M16 22 25 9" pathLength="1" />
              <path d="M20 31 33 27" pathLength="1" />
            </svg>
          </span></span>
          <span><em className="home-product-hero-highlight">
            Tự tin
            <svg className="home-hero-underline" viewBox="0 0 200 18" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path d="M3 13.5C42 6.5 96 4 197 8.5" pathLength="1" />
            </svg>
          </em> bước vào phỏng vấn.</span>
        </h1>
        <h2 className="sr-only">Nền tảng luyện phỏng vấn trực tuyến thông minh cùng AI và Mentor</h2>
        <p>Từ CV đến buổi phỏng vấn đầu tiên, luyện tập cùng AI, nhận góp ý từ mentor và biết rõ điều bạn cần cải thiện.</p>
        <div className="home-product-hero-actions">
          <span className="home-hero-primary-wrap">
            <svg className="home-hero-arrow" viewBox="0 0 90 70" aria-hidden="true" focusable="false">
              <path className="home-hero-arrow-shaft" d="M8 6C10 30 30 52 78 50" pathLength="1" />
              <path className="home-hero-arrow-head" d="M66 40 79 50 66 60" pathLength="1" />
            </svg>
            <Button asChild variant="outline" size="lg" data-button-surface="none" className="home-product-hero-primary">
              <Link to="/interview">Bắt đầu luyện tập <ArrowRight size={18} aria-hidden="true" /></Link>
            </Button>
          </span>
          <Button asChild variant="outline" size="lg" className="home-product-hero-secondary">
            <a href="#features">Khám phá tính năng</a>
          </Button>
        </div>
        <ul className="home-product-hero-benefits">
          {["Lộ trình rõ ràng", "Nội dung sát thực tế", "Đồng hành cùng mentor"].map(text => (
            <li key={text}><CheckCircle2 size={16} aria-hidden="true" />{text}</li>
          ))}
        </ul>
      </div>
      <InterviewPreview />
    </section>
  );
}
